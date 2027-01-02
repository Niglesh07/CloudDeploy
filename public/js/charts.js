import { el } from "./ui.js";

function svgEl(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
    }
    return node;
}

/**
 * Clean responsive stacked bar chart for Deployment Activity (zero external libs).
 */
export function renderDeploymentChart(series = []) {
    const wrap = el("div", { class: "chart-container" });
    if (!series.length) {
        wrap.appendChild(el("div", { class: "state-desc", text: "No deployment data available." }));
        return wrap;
    }

    const width = 620;
    const height = 190;
    const pad = { top: 16, right: 16, bottom: 28, left: 28 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;

    const maxVal = Math.max(
        2,
        ...series.map(d => (d.successful || 0) + (d.failed || 0) + (d.pending || 0))
    );

    const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart-svg", role: "img", "aria-label": "Deployment activity chart" });

    // Horizontal grid lines
    const steps = 4;
    for (let i = 0; i <= steps; i += 1) {
        const y = pad.top + (innerH / steps) * i;
        const val = Math.round(maxVal - (maxVal / steps) * i);
        svg.appendChild(svgEl("line", {
            x1: pad.left, y1: y, x2: width - pad.right, y2: y,
            stroke: "var(--border-subtle)", "stroke-dasharray": i === steps ? "" : "3 4"
        }));
        const lbl = svgEl("text", {
            x: pad.left - 8, y: y + 4,
            "text-anchor": "end", fill: "var(--text-muted)", "font-size": 10
        });
        lbl.textContent = String(val);
        svg.appendChild(lbl);
    }

    const slotW = innerW / series.length;
    const barW = Math.min(34, slotW * 0.54);

    series.forEach((d, idx) => {
        const x = pad.left + slotW * idx + (slotW - barW) / 2;
        let currentY = pad.top + innerH;

        const segments = [
            { value: d.successful || 0, color: "var(--success)", name: "Successful" },
            { value: d.failed || 0, color: "var(--error)", name: "Failed" },
            { value: d.pending || 0, color: "var(--warning)", name: "Pending" }
        ];

        segments.forEach(seg => {
            if (!seg.value) return;
            const h = Math.max(3, (seg.value / maxVal) * innerH);
            currentY -= h;
            const rect = svgEl("rect", {
                x, y: currentY, width: barW, height: h, rx: 3, fill: seg.color
            });
            const title = svgEl("title");
            title.textContent = `${d.label}: ${seg.value} ${seg.name}`;
            rect.appendChild(title);
            svg.appendChild(rect);
        });

        const xLbl = svgEl("text", {
            x: pad.left + slotW * idx + slotW / 2,
            y: height - 8,
            "text-anchor": "middle",
            fill: "var(--text-muted)",
            "font-size": 10.5
        });
        xLbl.textContent = d.label;
        svg.appendChild(xLbl);
    });

    wrap.appendChild(svg);
    wrap.appendChild(el("div", { class: "chart-legend" },
        el("span", { class: "legend-item" }, el("span", { class: "legend-swatch", style: "background:var(--success)" }), "Successful"),
        el("span", { class: "legend-item" }, el("span", { class: "legend-swatch", style: "background:var(--error)" }), "Failed"),
        el("span", { class: "legend-item" }, el("span", { class: "legend-swatch", style: "background:var(--warning)" }), "Pending / Active")
    ));
    return wrap;
}

/**
 * Clean responsive SVG line chart for CloudWatch CPU or Network Traffic metrics.
 */
export function renderLineChart({ points = [], color = "var(--primary)", unit = "%", label = "Metric" }) {
    const wrap = el("div", { class: "chart-container" });
    if (!points.length) {
        wrap.appendChild(el("div", {
            class: "state-box",
            style: "padding:24px 12px;"
        }, el("div", { class: "state-desc", text: "No live datapoints available yet." })));
        return wrap;
    }

    const width = 560;
    const height = 180;
    const pad = { top: 16, right: 16, bottom: 26, left: 42 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;

    const maxVal = Math.max(1, ...points.map(p => p.value)) * 1.15;
    const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart-svg", role: "img", "aria-label": label });

    for (let i = 0; i <= 4; i += 1) {
        const y = pad.top + (innerH / 4) * i;
        const val = (maxVal - (maxVal / 4) * i).toFixed(maxVal >= 10 ? 0 : 1);
        svg.appendChild(svgEl("line", {
            x1: pad.left, y1: y, x2: width - pad.right, y2: y,
            stroke: "var(--border-subtle)", "stroke-dasharray": i === 4 ? "" : "3 4"
        }));
        const lbl = svgEl("text", {
            x: pad.left - 6, y: y + 4,
            "text-anchor": "end", fill: "var(--text-muted)", "font-size": 10
        });
        lbl.textContent = `${val}${unit}`;
        svg.appendChild(lbl);
    }

    const coords = points.map((p, i) => {
        const x = pad.left + (points.length === 1 ? innerW / 2 : (innerW / (points.length - 1)) * i);
        const y = pad.top + innerH - (p.value / maxVal) * innerH;
        return { x, y, ...p };
    });

    const dPath = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    svg.appendChild(svgEl("path", { d: dPath, fill: "none", stroke: color, "stroke-width": 2.2, "stroke-linecap": "round", "stroke-linejoin": "round" }));

    coords.forEach(c => {
        const dot = svgEl("circle", { cx: c.x, cy: c.y, r: 3, fill: color });
        const t = svgEl("title");
        t.textContent = `${new Date(c.timestamp).toLocaleTimeString()}: ${c.value}${unit}`;
        dot.appendChild(t);
        svg.appendChild(dot);
    });

    wrap.appendChild(svg);
    return wrap;
}
