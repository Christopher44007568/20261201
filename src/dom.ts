import { icon } from "./icons";
import type { TargetKind } from "./types";

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function emit(
  element: Element,
  name: string,
  detail: Record<string, unknown> = {},
): void {
  element.dispatchEvent(
    new CustomEvent(name, {
      bubbles: true,
      composed: true,
      detail,
    }),
  );
}

export function kindIcon(kind: TargetKind, size = 12): string {
  return icon(kind === "section" ? "section" : kind, size);
}

export function kindClass(kind: TargetKind): string {
  return kind;
}

export function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "刚刚";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function checkedIcon(): string {
  return icon("check", 10);
}

export function figureSvg(targetId: string): string {
  if (targetId === "fig-flow") {
    return `
      <svg viewBox="0 0 560 150" role="img" aria-label="数据交换消息流程示意图">
        <defs>
          <marker id="arrow-flow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0 0 7 3.5 0 7Z" fill="#8294ad"/>
          </marker>
        </defs>
        <rect x="24" y="43" width="100" height="48" rx="7" fill="#eff4ff" stroke="#b9cdf5"/>
        <text x="74" y="63" text-anchor="middle" fill="#365b9f" font-size="10" font-weight="600">请求方</text>
        <text x="74" y="78" text-anchor="middle" fill="#7184a2" font-size="7.5">生成事务标识</text>
        <rect x="217" y="27" width="126" height="80" rx="8" fill="#f8fafc" stroke="#c7d0dd"/>
        <text x="280" y="51" text-anchor="middle" fill="#405069" font-size="10" font-weight="600">交换域网关</text>
        <rect x="231" y="63" width="98" height="16" rx="3" fill="#edf0f4"/>
        <text x="280" y="74" text-anchor="middle" fill="#6d798b" font-size="7.5">鉴权 · 策略 · 审计</text>
        <rect x="436" y="43" width="100" height="48" rx="7" fill="#edf8f3" stroke="#b7ddcd"/>
        <text x="486" y="63" text-anchor="middle" fill="#2a7158" font-size="10" font-weight="600">响应方</text>
        <text x="486" y="78" text-anchor="middle" fill="#678f7f" font-size="7.5">执行并返回结果</text>
        <line x1="127" y1="66" x2="206" y2="66" stroke="#8294ad" stroke-width="1.2" marker-end="url(#arrow-flow)"/>
        <line x1="347" y1="66" x2="425" y2="66" stroke="#8294ad" stroke-width="1.2" marker-end="url(#arrow-flow)"/>
        <path d="M425 99 H347" stroke="#aeb8c5" stroke-width="1" stroke-dasharray="3 3" marker-end="url(#arrow-flow)"/>
        <path d="M206 99 H127" stroke="#aeb8c5" stroke-width="1" stroke-dasharray="3 3" marker-end="url(#arrow-flow)"/>
        <text x="277" y="114" text-anchor="middle" fill="#8792a3" font-size="7.5">响应与审计回执</text>
      </svg>`;
  }
  return `
    <svg viewBox="0 0 560 150" role="img" aria-label="工业数据交换系统架构示意图">
      <defs>
        <marker id="arrow-arch" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0 0 7 3.5 0 7Z" fill="#8294ad"/>
        </marker>
      </defs>
      <rect x="22" y="30" width="128" height="90" rx="9" fill="#f7f9fc" stroke="#cdd6e2" stroke-dasharray="4 3"/>
      <text x="36" y="47" fill="#67758a" font-size="8.5" font-weight="700">生产域</text>
      <rect x="36" y="58" width="100" height="23" rx="4" fill="#eef4ff" stroke="#c2d3f3"/>
      <text x="86" y="73" text-anchor="middle" fill="#44618f" font-size="8.5">PLC / 边缘节点</text>
      <rect x="36" y="87" width="100" height="23" rx="4" fill="#eef4ff" stroke="#c2d3f3"/>
      <text x="86" y="102" text-anchor="middle" fill="#44618f" font-size="8.5">工业数据源</text>
      <rect x="197" y="22" width="166" height="106" rx="9" fill="#f8fafc" stroke="#c7d0dd"/>
      <text x="211" y="39" fill="#67758a" font-size="8.5" font-weight="700">交换域</text>
      <rect x="211" y="50" width="138" height="20" rx="3" fill="#eff4ff" stroke="#cad8f1"/>
      <text x="280" y="64" text-anchor="middle" fill="#405e92" font-size="8">协议适配 · 数据校验</text>
      <rect x="211" y="76" width="138" height="20" rx="3" fill="#eff4ff" stroke="#cad8f1"/>
      <text x="280" y="90" text-anchor="middle" fill="#405e92" font-size="8">策略引擎 · 访问控制</text>
      <rect x="211" y="102" width="138" height="20" rx="3" fill="#eff4ff" stroke="#cad8f1"/>
      <text x="280" y="116" text-anchor="middle" fill="#405e92" font-size="8">路由 · 审计 · 限流</text>
      <rect x="410" y="30" width="128" height="90" rx="9" fill="#f7fbf9" stroke="#c4ddd2" stroke-dasharray="4 3"/>
      <text x="424" y="47" fill="#587d6e" font-size="8.5" font-weight="700">消费域</text>
      <rect x="424" y="58" width="100" height="23" rx="4" fill="#edf8f3" stroke="#bde0d1"/>
      <text x="474" y="73" text-anchor="middle" fill="#397760" font-size="8.5">业务应用</text>
      <rect x="424" y="87" width="100" height="23" rx="4" fill="#edf8f3" stroke="#bde0d1"/>
      <text x="474" y="102" text-anchor="middle" fill="#397760" font-size="8.5">数据服务</text>
      <line x1="151" y1="75" x2="188" y2="75" stroke="#8294ad" stroke-width="1.2" marker-end="url(#arrow-arch)"/>
      <line x1="372" y1="75" x2="401" y2="75" stroke="#8294ad" stroke-width="1.2" marker-end="url(#arrow-arch)"/>
      <rect x="249" y="133" width="62" height="13" rx="6.5" fill="#f1f3f6"/>
      <text x="280" y="142" text-anchor="middle" fill="#738095" font-size="7">TLS 1.3</text>
    </svg>`;
}
