<script>
    import { Icon } from "$lib/ui/icon";
    import { Tooltip } from "$lib/ui/tooltip";
    import { translate } from "$lib/translation";
    import { fly } from "svelte/transition";
    let {
        message,
        icon=undefined,
        onclick=evt => {},
        /** @prop @type {function|undefined} Function to dismiss this message (setting this will show the dismiss button) */
        ondismiss=undefined
    } = $props()

    let dismissHovered = $state.raw(false)
</script>


<div
    class=message-ctrl
    transition:fly
>
    <button
        class=message
        onclick={onclick}
    >
        {#if icon}
            <Icon
                src={icon}
                size=1.5em
            />
        {/if}
        {message}
    </button>
    {#if ondismiss !== undefined}
        <button
            class=dismiss
            onclick={ondismiss}
            aria-label={translate("Dismiss")}
            onmouseenter={() => dismissHovered = true}
            onmouseleave={() => dismissHovered = false}
            onfocusin={() => dismissHovered = true}
            onfocusout={() => dismissHovered = false}
        >
            <Icon
                src="/icons/sym-close.svg"
                size=.75rem
            />
            <Tooltip
                bind:shown={dismissHovered}
                position="bottom"
            >
                {translate("Dismiss")}
            </Tooltip>
        </button>
    {/if}
</div>

<style>
    /* the bubble */
    .message-ctrl {
        display: flex;
        flex-direction: row;
        align-items: center;
        background-color: var(--outline);
        color: var(--base);
        border-radius: .5rem;
        overflow: hidden;
    }
    /* buttons inside the bubble are transparent, so they look like part of it */
    .message,
    .dismiss {
        display: flex;
        flex-direction: row;
        align-items: center;
        margin: 0;
        border: none;
        background-color: transparent;
        color: inherit;
    }
    .message {
        flex-grow: 1;
        gap: .5rem;
        padding: .5rem 1rem;
        transition: background-color .2s;
    }
    .message:hover,
    .message:hover + .dismiss,
    .message:focus,
    .message:focus + .dismiss {
        outline: none;
        background-color: color-mix(in srgb, var(--base) 15%, transparent);
    }
    .dismiss {
        align-self: stretch;
        padding: 0 1rem 0 .5rem;
        color: color-mix(in srgb, var(--base) 50%, transparent);
        transition: color .2s, background-color .2s;
    }
    .dismiss:hover,
    .dismiss:focus-visible {
        outline: none;
        color: var(--base);
    }
</style>
