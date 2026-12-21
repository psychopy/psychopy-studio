<script>
    import { Dialog, DialogButton } from "$lib/ui/dialog";
    import { Card } from "$lib/ui/card";
    import { onMount } from "svelte";
    import { translate } from "$lib/translation";
    import { electron } from "$lib/globals.svelte";

    let {
        shown=$bindable()
    } = $props();

    let allNews = $state([])
    // when the app was last closed (undefined if not known, e.g. first launch or running in browser)
    let lastDate = electron?.state.getLastDate() ? new Date(electron.state.getLastDate()) : undefined
    // filter for just news since last app open
    let items = $derived(
        allNews.filter(
            item => lastDate === undefined || new Date(item.date) > lastDate
        )
    )

    onMount(async () => {
        // get news
        await fetch("/api/news").then(
            resp => resp.json()
        ).then(
            resp => allNews.push(...resp)
        )
        // only show dialog if there's unviewed items
        shown = items.length
    })
</script>

<Dialog
    title={translate("News")}
    bind:shown={shown}
    shrink
>
    <div class=content>
        {#each items as item}
            <Card>
                {@html item.content}
            </Card>
        {/each}
    </div>
    {#snippet buttons()}
        <DialogButton action=OK />
    {/snippet}
</Dialog>

<style>
    .content {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 2rem;
        width: 45rem;
    }

    .content :global(h1) {
        font-size: 1.5rem;
    }
</style>
