<script>
    import InputTextCtrl from "./InputTextCtrl.svelte";
    import { Button } from "$lib/ui/button";
    import { browseFileOpen, browseFolderOpen } from "$lib/utils/files.js";
    import { translate } from "$lib/translation";
    import { getContext } from "svelte";

    let {
        value=$bindable(),
        /**@prop {array<string>|"/"} [filetypes] Allowed file types (list of extensions), or "/" to browse for a folder */
        filetypes=undefined,
        /** @prop @type {string|undefined} Placeholder text to display before typing */
        placeholder=undefined,
        /** @prop @type {boolean} Style this code to show that its value is code and not a string */
        code=false,
        /** @prop @type {Snippet} Snippet defining any markers to add to the left of the control */
        markers=undefined,
        /** @prop @type {Snippet} Options to show while typing (supplied as <option> elements, like in a data list), will be provided with the current value */
        options=undefined,
        /** @prop @type {Snippet} Additional controls */
        buttons:_buttons=undefined,
        /** @prop {(value, options) => boolean} validate Function which tells us whether the value of this control is valid */
        validate=(value, options) => true,
        /** @prop {boolean} valid Whether or not this control is valid, according to the given validate function */
        valid=$bindable(),
        /** @prop {boolean} disabled Disable this control */
        disabled=false,
        /** @prop @interface object Other keys will be passed to <InputTextCtrl> */
        ...attrs
    } = $props()

    let current = getContext("current")
    
    async function browse() {
        let result
        
        if (filetypes === "/") {
            result = await browseFolderOpen(current.experiment?.file?.parentletypes)
        } else {
            result = await browseFileOpen(filetypes, current.experiment?.file?.parent)
        }

        return result?.file
    }
</script>

<InputTextCtrl 
    bind:value={value}
    bind:valid={valid}
    placeholder={placeholder}
    code={code}
    markers={markers}
    options={options}
    validate={validate}
    disabled={disabled}
    {...attrs}
>
    {#snippet buttons()}
        <Button
            icon="/icons/btn-open.svg"
            tooltip={translate("Browse for file...")}
            data-testid=browse-file
            onclick={async evt => value = await browse()}
            disabled={disabled}
            small
        />
        {@render _buttons?.()}
    {/snippet}
</InputTextCtrl>