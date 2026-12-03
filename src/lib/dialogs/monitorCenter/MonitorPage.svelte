<script>
    import { ListDetail, ListDetailItem } from "$lib/ui/listdetail";
    import { Button } from "$lib/ui/button";
    import { getContext } from "svelte";
    import { python } from "$lib/globals.svelte";
    import MonitorConfigurationPanel from "./MonitorConfiguration.svelte";
    import { translate } from "$lib/translation";
    import { makeUnique } from "$lib/utils/tools/namespace.js";
    import { MonitorConfiguration } from "./configuration.svelte";

    let {
        details=$bindable()
    } = $props()

    let monitors = getContext("monitors");

    // on rename calibration, reassign key
    $effect(() => {
        for (let [key, calib] of Object.entries(details.calibrations)) {
            if (!(calib.name in details.calibrations)) {
                details.calibrations[calib.name] = calib
                delete details.calibrations[key]
            }
        }
    })
</script>

<ListDetail
    placeholder={translate("Click on a calibration to configure it, or click 'New calibration' to add one")}
>
    {#each Object.entries(details.calibrations || {}) as [calibName, calib], i}
        <ListDetailItem
            label={calibName}
            data={calib}
            bind:selected={
                () => monitors.selection?.calibration === calibName,
                (value) => {
                    if (value) {
                        monitors.selection.calibration = calibName
                    }
                }
            }
            initial={i===0}
        >
            {#if details.calibrations[calibName]}
                <MonitorConfigurationPanel 
                    bind:calib={details.calibrations[calibName]}
                />
            {/if}
        </ListDetailItem>
    {/each}
    <Button
        onclick={evt => {
            // create unique name
            let name = makeUnique("calibration", Object.keys(details.calibrations))
            // create calib object
            details.calibrations[name] = new MonitorConfiguration(details.name, name)
            details.calibrations[name].fromJSON({
                "calibDate": new Date().getUTCDate(),
                "distance": 55,
                "sizePix": [],
                "width": 50,
                "usebits": false,
                "gammaGrid": "[[0. 1. 1.]\n [0. 1. 1.]\n [0. 1. 1.]\n [0. 1. 1.]]"
            })
        }}
        label={translate("New calibration")}
        icon="/icons/btn-add.svg"
        tooltip={translate("Add a new monitor configuration")}
        small
        horizontal
    />
</ListDetail>
