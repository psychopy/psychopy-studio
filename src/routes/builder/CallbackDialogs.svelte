<script>
    import { dialogs as show } from "./callbacks.svelte";
    import { NewDlg, NewProjectDlg } from "$lib/dialogs/newProject";
</script>

<NewDlg
    bind:shown={show.newDlg}
/>
<NewProjectDlg
    bind:shown={show.newProjectDlg}
/>