<script>
    import { onMount, onDestroy, getContext } from 'svelte';
    import Tooltip from '$lib/ui/tooltip/Tooltip.svelte';
    import Menu from '$lib/ui/menu/Menu.svelte';
    import { Icon } from "$lib/ui/icon";

    let {
        /** @prop @type {String} Label for this page's tab */
        label=$bindable(),
        /** @prop @type {String|undefined} Path to an icon for this page's tab */
        icon=undefined,
        /** @binding Control whether this page is selected */
        selected=$bindable(),
        /** @prop @type {boolean} Whetehr this tab should be highlighted */
        highlight=false,
        /** @prop @type {function|undefined} Function to close the tab (setting this will show the 
         * close button) */
        close=undefined,
        /** @prop @type {string|undefined} Tooltip when hovered over close button */
        closeTooltip=undefined,
        /** @prop @type {any} Arbitrary data relating to this page */
        data={},
        /** @prop {Snippet} contextMenu Menu with which to replace the default context menu on this tab */
        contextMenu=undefined,
        /** @prop {boolean} initial Start off with this item selected, if no others are */
        initial=false,
        /** @prop {Snippet} children Child elements make up the contents of this page */
        children=undefined,
        /** @prop {ComponentProps} props Other props are passed to the tab button */
        ...props
    } = $props()

    // get context
    let siblings = getContext("siblings")
    // get own handle
    let handle;

    
    $effect(() => {
        // if siblings not initialised yet, do nothing
        if (siblings.selected === undefined) {
            return
        }
        // update parent on selection
        if (selected) {
            if (siblings.selected.index !== handle) {
                siblings.selected.index = handle;
            }
            siblings.selected.data = data;
            siblings.selected.page = children;
        }
    })
    
    // register self with notebook on mount
    onMount(() => {
        siblings.all.push({
            handle: handle,
            initial: initial,
            select: () => selected = true
        })
    })
    // unregister on destroy (finding by handle, as the entry itself gets proxied by the notebook's state)
    onDestroy(() => {
        let index = siblings.all.findIndex(page => page?.handle === handle)
        if (index >= 0) {
            delete siblings.all[index]
        }
    })

    let closeHovered = $state.raw(false)

    let contextMenuParams = $state({
        pos: {
            x: undefined,
            y: undefined
        },
        show: false
    })

</script>

<!-- tab button for this page -->
<Menu
    bind:shown={contextMenuParams.show}
    bind:position={contextMenuParams.pos}
>
    {@render contextMenu?.()}
</Menu>

<div 
    class=tab-container
    class:current={selected}
>
    <button
        class="notebook-tab"
        onclick={evt => selected = true}
        onauxclick={evt => {
            // do close method
            close(evt);
            // select default tab
            siblings.selected.index = undefined;
        }}
        oncontextmenu={(evt) => {
            evt.preventDefault();
            contextMenuParams.pos.x = evt.pageX;
            contextMenuParams.pos.y = evt.pageY;
            contextMenuParams.show = true;
        }}
        ondragover={() => selected = true}
        class:close
        bind:this={handle}
        role=tab
        {...props}
    >
        {#if icon}
            <Icon 
                src={icon}
            />
        {/if}
        <span class=label class:highlight={highlight}>
            {label}
        </span>
    </button>
    {#if close !== undefined}
        <button
            class=close-btn
            onclick={(evt) => {
                // do close method
                close(evt);
                // select default tab
                siblings.selected.index = undefined;
            }}
            onmouseenter={() => {closeHovered = true}}
            onmouseleave={() => {closeHovered = false}}
            onfocusin={() => {closeHovered = true}}
            onfocusout={() => {closeHovered = false}}
        >
            <Icon 
                src="/icons/sym-close.svg"
                size=.75rem
            />
            {#if closeTooltip}
                <Tooltip
                    bind:shown={closeHovered}
                    position="bottom"
                >
                    {closeTooltip}
                </Tooltip>
            {/if}
        </button>
    {/if}
</div>

<style>
    button.notebook-tab,
    button.close-btn {
        border: none;
        outline: none;
        background-color: transparent;
    }
    .tab-container {
        display: flex;
        flex-direction: row;
        gap: 0;
        transition: background .2s;
        border: 1px solid var(--overlay);
        border-bottom: none;
        background: var(--crust) linear-gradient(transparent 0%, transparent 75%, rgba(0, 0, 0, 0.025) 100%);
    }
    :global(.tab-container) + .tab-container {
        border-left: none;
    }
    .tab-container.current {
        background: var(--base);
    }
    .tab-container:hover,
    .notebook-tab:focus,
    .notebook-tab:focus + .close-btn {
        background-color: var(--mantle);
        background: var(--mantle) linear-gradient(transparent 0%, transparent 75%, rgba(0, 0, 0, 0.01) 100%);
    }
    .notebook-tab {
        display: flex;
        flex-direction: row;
        align-items: center;
        padding: .5rem 1rem;
    }
    .notebook-tab.close {
        padding-right: .5rem;
    }
    .notebook-tab .label {
        text-wrap: nowrap;
    }
    .notebook-tab .label.highlight {
        font-weight: bold;
    }
    
    .close-btn {
        color: color-mix(in srgb var(--text) 50%, transparent);
        padding: .5rem 1rem;
        padding-left: .5rem;
    }
    .close-btn:hover,
    .close-btn:focus {
        color: var(--red);
    }

    .tab-container.current {
        z-index: 2;
    }
</style>