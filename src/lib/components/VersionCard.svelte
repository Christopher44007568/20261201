<script lang="ts">
  import type { VersionInput } from '../types';

  export let version: VersionInput;
  export let paragraphCount: number;
  export let onLabel: (label: string) => void;
  export let onText: (text: string) => void;

  function handleLabel(event: Event) {
    onLabel((event.currentTarget as HTMLInputElement).value);
  }

  function handleText(event: Event) {
    onText((event.currentTarget as HTMLTextAreaElement).value);
  }
</script>

<section class="version-card">
  <header>
    <input
      type="text"
      value={version.label}
      on:input={handleLabel}
    />
    <span class="paragraph-count">{paragraphCount} 段</span>
  </header>
  <textarea
    value={version.text}
    placeholder="粘贴该版本序言，段落之间可用空行或换行分隔"
      on:input={handleText}
  ></textarea>
</section>
