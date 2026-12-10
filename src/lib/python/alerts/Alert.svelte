<script>
    import { Breadcrumbs } from "$lib/ui/breadcrumbs";
    import { Card } from "$lib/ui/card";
    import { translate } from "$lib/translation";
    import { fly } from "svelte/transition";

    /**
     * @typedef {Object} Props
     * @property {number|string} code Numeric code for this alert
     * @property {string} message This alert's message
     * @property {string} category Category to which this alert belongs
     * @property {string} file File to which this alert pertains
     * @property {string} element Element to which this alert pertains
     * @property {(evt: PointerEvent, target: string) => {}} onnavigate Function to call when a breadcrumb is clicked on
     *
     * @type {Props}
     */
    let {
        code,
        message,
        category,
        file=undefined,
        element=undefined,
        onnavigate=(evt, target) => {}
    } = $props()
</script>

<Card
    transition={fly}
>
    {#snippet header()}
        <h3>
            {translate("{} Alert").replace("{}", category)}
        </h3>
        <code
            style:color=var(--outline)
        >
            #{code}
        </code>
    {/snippet}

    <span>
        {message}
    </span>
    <a
        href="https://docs.psychopy.org/alerts/{code}.html"
        target="_blank"
    >
        {translate("More info")}
    </a>

    {#snippet footer()}
        <Breadcrumbs
            experiment={file}
            element={element}
            onnavigate={onnavigate}
        />
    {/snippet}
</Card>

<style>
    h3 {
        margin-top: 0;
        margin-bottom: .5rem;
    }
</style>
