import { Experiment, Script, Routine, StandaloneRoutine } from "$lib/experiment";
import { Clipboard } from "$lib/utils/clipboard";
/** @import { Component, LoopInitiator, LoopTerminator } from "$lib/experiment" */


class BuilderState {
    /** @type {string|undefined} Username of the Pavlovia user currently logged in, if any */
    user = $state(undefined)
    /**
     * @type {object|undefined} Pavlovia project the current experiment is synced with, if any, as returned by
     * `git.getProjectInfo` (i.e. GitLab project info)
     */
    project = $state(undefined)
    /** @type {Experiment} Experiment currently open in Builder */
    experiment = $state(new Experiment())
    /** @type {{shown: boolean, script: Script}} README for the current experiment, and whether it's shown */
    readme = $state({
        shown: false,
        script: new Script("readme.md")
    })
    /** @type {{shown: boolean}} Whether the tip of the day dialog is shown */
    tip = $state({
        shown: false
    })
    /** @type {string|undefined} ID of the Routine whose tab is selected in the Routines panel */
    tab = $state(undefined)
    /**
     * @type {string|undefined} ID of the element (Component, Loop or settings) whose params dialog
     * was most recently opened (set `dialogShown` to show it)
     */
    dialog = $state(undefined)
    /**
     * @type {boolean} Whether the params dialog is shown
     */
    dialogShown = $state.raw(false)
    /**
     * @type {Component|Routine|StandaloneRoutine|LoopInitiator|LoopTerminator|undefined} Element
     * currently being dragged, if any: a Component within a Routine, or a Routine or Loop within
     * the flow
     */
    moving = $state(undefined)
    /**
     * @type {number|undefined} Index in the flow of the element being moved (as the same Routine
     * can appear more than once)
     */
    movingIndex = $state(undefined)
    /**
     * @type {Routine|StandaloneRoutine|LoopInitiator|LoopTerminator|undefined} Element waiting to
     * be inserted into the flow, if any (a Loop is inserted as its initiator, then its terminator)
     */
    inserting = $state(undefined)
    /** @type {Clipboard} Clipboard for copying and pasting Routines and Components */
    clipboard = new Clipboard()
    /** @type {boolean} Show "Python error..." popups? Setting this as false mutes them */
    errorPopups = $state(true)

    /** @type {Routine|StandaloneRoutine|undefined} Routine whose tab is selected in the Routines panel */
    routine = $derived(this.experiment.elementById(this.tab))
    /** @type {HasParams|undefined} Element being edited in a params dialog (only elements with params can be edited) */
    dialogElement = $derived.by(() => {
        let element = this.experiment.elementById(this.dialog)
        if (element?.params) {
            return element
        }
    })

    /**
     * Navigate to an element by name, selecting its Routine's tab and/or opening its params
     * dialog as appropriate. Names are for references from outside (e.g. alerts, other windows),
     * within this window just set `tab`/`dialog` to the element's ID (and `dialogShown` to true).
     *
     * @param {string} name Name of the Routine, Component or Loop to navigate to
     */
    navigate(name) {
        // resolve element from name
        let element = this.experiment.elementByName(name)
        // do nothing if there's no such element
        if (!element) {
            return
        }
        if (element instanceof Routine || element instanceof StandaloneRoutine) {
            // Routines just need their tab selecting
            this.tab = element.id
        } else {
            // anything else is shown in a dialog, after selecting its Routine (if it has one)
            if (element.routine) {
                this.tab = element.routine.id
            }
            this.dialog = element.id
            this.dialogShown = true
        }
    }
}


export let current = new BuilderState()
