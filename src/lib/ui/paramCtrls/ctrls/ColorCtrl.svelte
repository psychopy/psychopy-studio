<script>
    import { validateColor } from "./validators.svelte.js";
    import SingleLineCtrl from "./SingleLineCtrl.svelte";
    import { Button } from "$lib/ui/button";
    import { ColorPickerDialog } from "$lib/dialogs/colorPicker";
    import { translate } from "$lib/translation";

    let {
        /** @prop @type {import("$lib/experiment").Param} Param object to which this ctrl pertains */
        param=$bindable(),
        /** @prop @type {boolean} Controls whether this control is disabled */
        disabled=false,
        /** @interface */
        ...attachments
    } = $props()

    let show = $state({
        dialog: false
    })

    // param controlling color space: usually shared, but can be specific to this param (e.g. lineColorSpace in Brush)
    let spaceParam = $derived(
        param.siblings.colorSpace ?? param.siblings[`${param.name}Space`]
    )
    // if there's no such param, just keep track of which page the dialog is on
    let fallbackSpace = $state.raw("rgb")

</script>


<SingleLineCtrl
    bind:param={param}
    disabled={disabled}
    {@attach element => param.registerValidator("color", validateColor, 5)}
    {...attachments}
/>

<Button
    icon="/icons/btn-colors.svg"
    tooltip={translate("Open color picker")}
    onclick={evt => show.dialog = true}
    small
/>

<ColorPickerDialog 
    bind:value={param.val}
    bind:space={
        () => spaceParam ? spaceParam.val : fallbackSpace,
        value => {
            if (spaceParam) {
                spaceParam.val = value
            } else {
                fallbackSpace = value
            }
        }
    }
    allowedSpaces={spaceParam ? spaceParam.allowedVals : ["named", "hex", "rgb"]}
    target=param
    bind:shown={show.dialog}
    buttonsDisabled={{
        OK: !param.valid,
        APPLY: !param.valid
    }}
/>