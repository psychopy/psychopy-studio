<script>
    import { Breadcrumbs } from "$lib/ui/breadcrumbs";
    import { fly } from "svelte/transition";
    import { translate } from "$lib/translation";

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

<div 
    class=alert
    transition:fly
>
    <header>
        <h3>
            {translate("{} Alert").replace("{}", category)}
        </h3>
        <code 
            style:color=var(--outline)
        >
            #{code}
        </code>
    </header>
    <span>
        {message}
    </span>
    <a 
        href="https://docs.psychopy.org/alerts/{code}.html"
        target="_blank"
    >
        {translate("More info")}
    </a>

    <footer>
        <Breadcrumbs 
            experiment={file}
            element={element}
            onnavigate={onnavigate}
        />
    </footer>
    
</div>

<style>
    .alert {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: .5rem;
        padding: 1rem;
        border-radius: .5rem;
        background-color: var(--base);
        border: 1px solid var(--overlay);
        
    }
    .alert header {
        display: grid;
        grid-template-columns: 1fr min-content;
        align-items: start;
    }
    h3 {
        margin-top: 0;
        margin-bottom: .5rem;
    }
    .alert footer {
        border-top: 1px solid var(--overlay);
        padding-top: .5rem;
    }
</style>