<script lang="ts">
  import type { ChangeKind } from '../types';
  import { kindLabel } from '../exporter';

  export let kind: ChangeKind;
</script>

<span class="badge {kind}" title={kind}>{kindLabel(kind)}</span>
