<script>
    /**
     * @typedef {Object} Props
     * @property {import("svelte").Snippet} [header] Content for the top of this card
     * @property {import("svelte").Snippet} [children] Main content of this card
     * @property {import("svelte").Snippet} [footer] Content for the bottom of this card, separated by a line
     * @property {(node: Element, params?: any, options?: { direction: "in" | "out" | "both" }) => import("svelte/transition").TransitionConfig} [transition] Transition to use when this card is added or removed (e.g. `fly` from svelte/transition), no transition by default
     * @property {any} [transitionParams] Parameters to pass to the transition
     *
     * @type {Props}
     */
    let {
        header=undefined,
        children=undefined,
        footer=undefined,
        transition=() => ({}),
        transitionParams=undefined
    } = $props()
</script>

<div
    class=card
    transition:transition={transitionParams}
>
    {#if header}
        <header>
            {@render header()}
        </header>
    {/if}
    {@render children?.()}
    {#if footer}
        <footer>
            {@render footer()}
        </footer>
    {/if}
</div>

<style>
    .card {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: .5rem;
        padding: 1rem;
        border-radius: .5rem;
        background-color: var(--base);
        border: 1px solid var(--overlay);
    }
    .card header {
        display: grid;
        grid-template-columns: 1fr min-content;
        align-items: start;
    }
    .card footer {
        border-top: 1px solid var(--overlay);
        padding-top: .5rem;
    }
</style>
