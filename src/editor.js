import { state } from './state.js';
import { elements } from './dom.js';

// 相邻两条切割线之间保留的最小间距 (比例)
const MIN_GAP = 0.04;
// 切割线可拖动的边界余量
const EDGE_MARGIN = 0.02;

/**
 * 根据分栏数生成等分切割点
 * @param {number} cols 分栏数 (2 | 3)
 * @returns {number[]} 切割点比例数组, 长度为 cols - 1
 */
export function defaultSplits(cols) {
    const n = cols || 2;
    const splits = [];
    for (let i = 1; i < n; i++) {
        splits.push(Number((i / n).toFixed(6)));
    }
    return splits;
}

/**
 * 获取或初始化当前页面的配置
 * 结构: {
 *   splits: [0.5]            // 两栏: 1 条切割线; 三栏: [0.333, 0.667] 2 条切割线
 *   sealLine: null | { x: 0.15 (左) / 0.85 (右), type: 'left'|'right' }
 * }
 * @param {number} pageIndex 页面索引 (1-based)
 * @returns {Object} 页面配置对象
 */
export function getPageConfig(pageIndex) {
    const cols = state.cols || 2;

    if (!state.pagesData[pageIndex]) {
        state.pagesData[pageIndex] = {
            splits: defaultSplits(cols),
            sealLine: null
        };
    }

    const config = state.pagesData[pageIndex];
    // 分栏数变化后保证切割点数量与栏数一致
    if (!Array.isArray(config.splits) || config.splits.length !== cols - 1) {
        config.splits = defaultSplits(cols);
    }

    return config;
}

/**
 * 智能识别栏间空白，返回各条切割线的推荐位置
 * 思路：把页面缩成小图，统计每一列像素的"着墨比例"，找到近白的竖直空白带，
 * 在等分位置附近挑选最靠近的空白带中心，避免切到文字。
 * @param {HTMLCanvasElement} canvas 当前渲染的画布
 * @param {number} cols 分栏数
 * @returns {number[]|null} 切割点比例数组，识别失败返回 null
 */
export function detectSplitsFromCanvas(canvas, cols) {
    if (!canvas || !canvas.width || !canvas.height) return null;

    // 缩小采样，保证性能
    const targetW = 900;
    const scale = Math.min(1, targetW / canvas.width);
    const w = Math.max(60, Math.round(canvas.width * scale));
    const h = Math.max(60, Math.round(canvas.height * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);

    let data;
    try {
        data = ctx.getImageData(0, 0, w, h).data;
    } catch (e) {
        return null; // 跨域图片无法读取像素
    }

    // 每列着墨比例（跳过页面上下边缘，避免页边空白干扰）
    const y0 = Math.floor(h * 0.05);
    const y1 = Math.floor(h * 0.95);
    const ink = new Float64Array(w);
    for (let x = 0; x < w; x++) {
        let dark = 0;
        let n = 0;
        for (let y = y0; y < y1; y += 2) {
            const i = (y * w + x) * 4;
            const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            if (lum < 170) dark++;
            n++;
        }
        ink[x] = n ? dark / n : 0;
    }

    // 连续空白带（着墨比例 < 2%）
    const runs = [];
    let start = -1;
    for (let x = 0; x < w; x++) {
        const blank = ink[x] < 0.02;
        if (blank && start < 0) start = x;
        if ((!blank || x === w - 1) && start >= 0) {
            runs.push([start, blank ? x : x - 1]);
            start = -1;
        }
    }

    const minRunW = Math.max(2, Math.round(w * 0.002));
    const maxRunW = Math.round(w * 0.12);
    const candidates = runs
        .filter(r => (r[1] - r[0] + 1) >= minRunW && (r[1] - r[0] + 1) <= maxRunW)
        .map(r => [(r[0] + r[1] + 1) / 2 / w, (r[1] - r[0] + 1) / w]);

    const splits = [];
    for (let i = 1; i < cols; i++) {
        const target = i / cols;
        const window = (0.5 / cols) * 0.65; // 允许偏离等分位的范围
        let best = null;
        let bestDist = Infinity;
        for (const [center, width] of candidates) {
            if (Math.abs(center - target) > window) continue;
            // 空白带越窄越可能是真正的栏间距，略微加权
            const dist = Math.abs(center - target) + width * 0.5;
            if (dist < bestDist) {
                bestDist = dist;
                best = center;
            }
        }
        splits.push(best === null ? target : best);
    }

    // 保证单调且间距足够，否则退回等分
    for (let i = 0; i < splits.length; i++) {
        const min = i === 0 ? EDGE_MARGIN : splits[i - 1] + MIN_GAP;
        const max = i === splits.length - 1 ? 1 - EDGE_MARGIN : splits[i + 1] - MIN_GAP;
        if (splits[i] < min || splits[i] > max) splits[i] = (i + 1) / cols;
    }
    splits.sort((a, b) => a - b);

    return splits;
}

/**
 * 对当前页重新智能识别切割线（并应用到所有页面）
 */
export function autoDetectSplits() {
    const canvas = elements.canvasWrapper.querySelector('canvas');
    const cols = state.cols || 2;
    const splits = detectSplitsFromCanvas(canvas, cols);
    if (!splits) {
        alert('未能识别，请手动拖动切割线');
        return;
    }
    for (let i = 1; i <= state.totalPages; i++) {
        getPageConfig(i).splits = [...splits];
    }
    renderSplitLines();
    alert(`已识别切割位置：${splits.map(v => (v * 100).toFixed(1) + '%').join(' / ')}`);
}

/**
 * 设置分栏数, 并把所有页面的切割线重置为等分位置
 * @param {number} cols 2 | 3
 */
export function setColumnCount(cols) {
    const n = Number(cols) === 3 ? 3 : 2;
    if (state.cols === n) return;
    state.cols = n;

    // 先按等分初始化，再尝试自动贴合栏间空白
    const canvas = elements.canvasWrapper.querySelector('canvas');
    const detected = (canvas && state.totalPages) ? detectSplitsFromCanvas(canvas, n) : null;

    for (let i = 1; i <= state.totalPages; i++) {
        getPageConfig(i).splits = detected ? [...detected] : defaultSplits(n);
    }

    if (state.pdfDoc || state.fileData) {
        renderSplitLines();
        updateExportSummary();
    }
}

/**
 * 渲染当前页的所有辅助线 (切割线 + 密封线)
 */
export function renderSplitLines() {
    // 清除现有的线
    elements.canvasWrapper.querySelectorAll('.split-line').forEach(e => e.remove());

    const config = getPageConfig(state.currentPage);

    // 1. 渲染切割线 (栏数 - 1 条)
    config.splits.forEach((pos, index) => {
        const handle = createLineElement(pos, 'split', (newIter) => {
            const min = index === 0 ? EDGE_MARGIN : config.splits[index - 1] + MIN_GAP;
            const max = index === config.splits.length - 1 ? 1 - EDGE_MARGIN : config.splits[index + 1] - MIN_GAP;
            const clamped = Math.max(min, Math.min(newIter, max));
            config.splits[index] = clamped;
            return clamped;
        }, String(index + 1));
        handle.classList.add(`split-${index + 1}`);
    });

    // 2. 渲染密封线 (如果存在)
    if (config.sealLine) {
        createLineElement(config.sealLine.x, 'seal', (newIter) => {
            config.sealLine.x = newIter;
            return newIter;
        }, '');

        // 更新按钮状态：显示取消
        elements.toggleSealLineBtn.innerHTML = '<span class="material-icons">close</span> 取消去除';
        elements.toggleSealLineBtn.classList.add('active-state');
    } else {
        // 更新按钮状态：显示添加
        elements.toggleSealLineBtn.innerHTML = '<span class="material-icons">format_shapes</span> 去除密封线';
        elements.toggleSealLineBtn.classList.remove('active-state');
    }

    // 启用相关操作按钮
    elements.toggleSealLineBtn.disabled = false;
    elements.applyToTypeBtn.disabled = false;
    elements.applyToAllBtn.disabled = false;

    updateExportSummary();
}

/**
 * 更新导出区提示: 原始页数 -> 输出页数
 */
export function updateExportSummary() {
    if (!elements.exportSummary) return;
    const cols = state.cols || 2;
    if (!state.totalPages) {
        elements.exportSummary.textContent = '';
        return;
    }
    elements.exportSummary.textContent = `${state.totalPages} 页 A3 × ${cols} 栏 → 输出 ${state.totalPages * cols} 页`;
}

/**
 * 创建辅助线 DOM 元素并绑定拖拽事件
 * @param {number} initialX 初始位置比例 (0-1)
 * @param {string} type 线条类型 ('split' | 'seal')
 * @param {Function} onUpdate 更新位置回调, 返回最终生效的比例 (可做夹紧处理)
 * @param {string} label 手柄上显示的文字 (切割线显示栏序号)
 */
function createLineElement(initialX, type, onUpdate, label = '') {
    const lineEl = document.createElement('div');
    lineEl.className = `split-line ${type}`;
    lineEl.style.left = `${initialX * 100}%`;
    if (label) lineEl.dataset.label = label;

    // 拖拽状态
    let isDragging = false;
    let startX = 0;
    let startLeft = 0; // 记录初始百分比

    const onDragStart = (clientX) => {
        isDragging = true;
        startX = clientX;
        // 获取当前 style.left 的百分比数值 (去除 %)
        startLeft = parseFloat(lineEl.style.left);
        lineEl.classList.add('dragging');
    };

    const onDragMove = (clientX) => {
        if (!isDragging) return;

        const rect = elements.canvasWrapper.getBoundingClientRect();
        const deltaX = clientX - startX;
        const deltaPercent = (deltaX / rect.width) * 100;

        let newPercent = startLeft + deltaPercent;

        // 边界限制 (0% - 100%)
        newPercent = Math.max(0, Math.min(newPercent, 100));

        // 回调可能返回夹紧后的值 (多栏时避免切割线互相穿越)
        const accepted = onUpdate(newPercent / 100);
        const percent = typeof accepted === 'number' ? accepted * 100 : newPercent;

        lineEl.style.left = `${percent}%`;
    };

    const onDragEnd = () => {
        isDragging = false;
        lineEl.classList.remove('dragging');
    };

    // Mouse Events
    const onMouseDown = (e) => {
        e.preventDefault(); // 防止选中文本
        onDragStart(e.clientX);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    };

    const onMouseMove = (e) => {
        if (!isDragging) return;
        e.preventDefault();
        onDragMove(e.clientX);
    };

    const onMouseUp = () => {
        onDragEnd();
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
    };

    // Touch Events (Mobile)
    const onTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        e.preventDefault(); // 防止页面滚动
        onDragStart(e.touches[0].clientX);
        document.addEventListener('touchmove', onTouchMove, { passive: false });
        document.addEventListener('touchend', onTouchEnd);
    };

    const onTouchMove = (e) => {
        if (!isDragging) return;
        e.preventDefault(); // 防止滚动
        onDragMove(e.touches[0].clientX);
    };

    const onTouchEnd = () => {
        onDragEnd();
        document.removeEventListener('touchmove', onTouchMove);
        document.removeEventListener('touchend', onTouchEnd);
    };

    lineEl.addEventListener('mousedown', onMouseDown);
    lineEl.addEventListener('touchstart', onTouchStart, { passive: false });

    elements.canvasWrapper.appendChild(lineEl);
    return lineEl;
}

/**
 * 切换密封线状态 (添加/移除)
 * 智能判断：奇数页默认左侧，偶数页默认右侧
 */
export function toggleSealLine() {
    const config = getPageConfig(state.currentPage);

    if (config.sealLine) {
        // 移除密封线
        config.sealLine = null;
    } else {
        // 添加密封线
        // 奇数页 (1, 3, 5): 左侧 (0.15)
        // 偶数页 (2, 4, 6): 右侧 (0.85)，与左侧对称，各留 15% 边距
        const isOdd = state.currentPage % 2 !== 0;
        if (isOdd) {
            config.sealLine = { x: 0.15, type: 'left' };
        } else {
            config.sealLine = { x: 0.85, type: 'right' };
        }
    }
    renderSplitLines();
}

/**
 * 批量应用配置到同类页面 (奇数页或偶数页)
 */
export function applySplitToType() {
    const currentConfig = getPageConfig(state.currentPage);
    const isCurrentOdd = state.currentPage % 2 !== 0;
    const typeName = isCurrentOdd ? '奇数页' : '偶数页';

    if (confirm(`确定将当前配置应用到所有${typeName}吗？`)) {
        for (let i = 1; i <= state.totalPages; i++) {
            const isIterOdd = i % 2 !== 0;
            if (isIterOdd === isCurrentOdd) {
                // 深拷贝配置
                state.pagesData[i] = JSON.parse(JSON.stringify(currentConfig));
            }
        }
        alert('已应用完成');
    }
}

/**
 * 批量应用配置到所有页面
 */
export function applySplitToAll() {
    const currentConfig = getPageConfig(state.currentPage);
    if (confirm(`确定将当前配置应用到所有 ${state.totalPages} 页吗？`)) {
        for (let i = 1; i <= state.totalPages; i++) {
            // 深拷贝配置
            state.pagesData[i] = JSON.parse(JSON.stringify(currentConfig));
        }
        alert('已应用到所有页面');
    }
}

