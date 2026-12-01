<script lang="ts">
  export let name:
    | 'branch'
    | 'upload'
    | 'search'
    | 'chevron'
    | 'file'
    | 'lock'
    | 'shield'
    | 'copy'
    | 'download'
    | 'close'
    | 'check'
    | 'alert'
    | 'code'
    | 'layers'
    | 'undo'
    | 'filter'
    | 'eye'
    | 'chevronDown'
    | 'chevronRight'
    | 'spark';
  export let size = 18;
  export let strokeWidth = 1.8;
</script>

<svg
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
  {#if name === 'branch'}
    <circle cx="6" cy="5" r="2.2" />
    <circle cx="18" cy="7" r="2.2" />
    <circle cx="17" cy="18" r="2.2" />
    <path d="M6 7.2v3.3c0 3.2 2.5 5.7 5.7 5.7H15" />
    <path d="M7 10.5h5.2c2.8 0 5-2.2 5-5" />
  {:else if name === 'upload'}
    <path d="M12 16V4" />
    <path d="m7 9 5-5 5 5" />
    <path d="M5 14.5v4A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-4" />
  {:else if name === 'search'}
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m16 16 4 4" />
  {:else if name === 'chevron' || name === 'chevronDown'}
    <path d="m7 9 5 5 5-5" />
  {:else if name === 'chevronRight'}
    <path d="m9 6 6 6-6 6" />
  {:else if name === 'file'}
    <path d="M6 3.5h7l5 5V20H6z" />
    <path d="M13 3.5v5h5" />
    <path d="M9 13h5M9 16.5h4" />
  {:else if name === 'lock'}
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    <path d="M12 14v2.5" />
  {:else if name === 'shield'}
    <path d="M12 3.2 19 6v5.3c0 4.4-2.8 7.7-7 9.5-4.2-1.8-7-5.1-7-9.5V6z" />
    <path d="m9 12 2 2 4-4" />
  {:else if name === 'copy'}
    <rect x="8" y="8" width="11" height="11" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  {:else if name === 'download'}
    <path d="M12 4v11" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M5 19.5h14" />
  {:else if name === 'close'}
    <path d="m6 6 12 12M18 6 6 18" />
  {:else if name === 'check'}
    <path d="m5 12.5 4.2 4.2L19 7" />
  {:else if name === 'alert'}
    <path d="M12 4 21 20H3z" />
    <path d="M12 9v5M12 17.2v.2" />
  {:else if name === 'code'}
    <path d="m8 7-5 5 5 5M16 7l5 5-5 5M14 4l-4 16" />
  {:else if name === 'layers'}
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
  {:else if name === 'undo'}
    <path d="M9 7 4 12l5 5" />
    <path d="M5 12h8.5a5 5 0 0 1 5 5v1" />
  {:else if name === 'filter'}
    <path d="M4 6h16l-6.2 7.1V19l-3.6-2v-3.9z" />
  {:else if name === 'eye'}
    <path d="M3 12s3.2-5.5 9-5.5 9 5.5 9 5.5-3.2 5.5-9 5.5S3 12 3 12Z" />
    <circle cx="12" cy="12" r="2.3" />
  {:else if name === 'spark'}
    <path d="m12 3 1.5 5.2L19 10l-5.5 1.8L12 17l-1.5-5.2L5 10l5.5-1.8z" />
    <path d="M19 16.5 19.7 19l2.3.8-2.3.8-.7 2.4-.7-2.4-2.3-.8 2.3-.8z" />
  {/if}
</svg>
