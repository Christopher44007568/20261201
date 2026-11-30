<script lang="ts">
  let {
    name,
    size = 18,
    strokeWidth = 1.8,
  }: { name: string; size?: number; strokeWidth?: number } = $props();
</script>

<svg
  class="icon"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={strokeWidth}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if name === "search"}
    <circle cx="11" cy="11" r="7"></circle>
    <path d="m20 20-4-4"></path>
  {:else if name === "link"}
    <path d="M10 13a5 5 0 0 0 7.1.1l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"></path>
    <path d="M14 11a5 5 0 0 0-7.1-.1l-2 2A5 5 0 0 0 12 20l1.1-1.1"></path>
  {:else if name === "layers"}
    <path d="m12 3-9 5 9 5 9-5-9-5Z"></path>
    <path d="m3 12 9 5 9-5"></path>
    <path d="m3 16 9 5 9-5"></path>
  {:else if name === "filter"}
    <path d="M4 5h16"></path>
    <path d="M7 12h10"></path>
    <path d="M10 19h4"></path>
  {:else if name === "chevron-down"}
    <path d="m6 9 6 6 6-6"></path>
  {:else if name === "chevron-right"}
    <path d="m9 18 6-6-6-6"></path>
  {:else if name === "arrow-right"}
    <path d="M5 12h14"></path>
    <path d="m13 6 6 6-6 6"></path>
  {:else if name === "arrow-left"}
    <path d="M19 12H5"></path>
    <path d="m11 18-6-6 6-6"></path>
  {:else if name === "close"}
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  {:else if name === "edit"}
    <path d="M12 20h9"></path>
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
  {:else if name === "check"}
    <path d="m5 12 4 4L19 6"></path>
  {:else if name === "clock"}
    <circle cx="12" cy="12" r="9"></circle>
    <path d="M12 7v5l3 2"></path>
  {:else if name === "database"}
    <ellipse cx="12" cy="5" rx="8" ry="3"></ellipse>
    <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"></path>
    <path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"></path>
  {:else if name === "book"}
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"></path>
  {:else if name === "list"}
    <path d="M8 6h13"></path>
    <path d="M8 12h13"></path>
    <path d="M8 18h13"></path>
    <path d="M3 6h.01"></path>
    <path d="M3 12h.01"></path>
    <path d="M3 18h.01"></path>
  {:else if name === "shield"}
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"></path>
    <path d="m9 12 2 2 4-4"></path>
  {:else if name === "save"}
    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"></path>
    <path d="M17 21v-8H7v8"></path>
    <path d="M7 3v5h8"></path>
  {:else if name === "maximize"}
    <path d="M8 3H5a2 2 0 0 0-2 2v3"></path>
    <path d="M21 8V5a2 2 0 0 0-2-2h-3"></path>
    <path d="M3 16v3a2 2 0 0 0 2 2h3"></path>
    <path d="M16 21h3a2 2 0 0 0 2-2v-3"></path>
  {:else if name === "keyboard"}
    <rect x="3" y="6" width="18" height="12" rx="2"></rect>
    <path d="M7 10h.01M11 10h.01M15 10h.01M19 10h.01M8 14h8"></path>
  {:else if name === "spark"}
    <path d="m12 3 1.3 4.2L17 9l-3.7 1.8L12 15l-1.3-4.2L7 9l3.7-1.8L12 3Z"></path>
    <path d="m19 14 .7 2.3L22 17l-2.3.7L19 20l-.7-2.3L16 17l2.3-.7L19 14Z"></path>
  {:else if name === "panel"}
    <rect x="3" y="4" width="18" height="16" rx="2"></rect>
    <path d="M9 4v16"></path>
  {:else if name === "more"}
    <circle cx="5" cy="12" r="1"></circle>
    <circle cx="12" cy="12" r="1"></circle>
    <circle cx="19" cy="12" r="1"></circle>
  {/if}
</svg>
