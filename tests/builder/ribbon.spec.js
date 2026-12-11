import { test } from "../fixtures.js";
import { getButtonByAction, expect } from "../tools.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";


test.describe("Builder ribbon", () => {
    // make the ribbon element available to all tests
    let ribbon;
    
    test.beforeAll(async ({ builder }) => {
		// use the window opened at startup (shared with other tests, so not closed afterwards)
		ribbon = await builder.locator("#ribbon");
	});

    /**
     * Helper function to click a button with the given action
     * 
     * @param {string} action Action of the button to click
     */
    async function clickBtn(action) {
        // get the ribbon button
        let btn = await getButtonByAction(ribbon, action);
        // make sure it exists
        expect(btn).toBeAttached();
        // click it
        return btn.click();
    }

    test("New file", async ({ app, builder }) => {
        // click the ribbon button
        await clickBtn("new");
        // this should open a dialog asking whether to make a new project or a new experiment
        let dlg = builder.getByTestId("new-dlg")
        await expect(dlg, "New button should open a dialog to choose project or experiment").toBeVisible()
        // choose new experiment
        await dlg.getByTestId("new-experiment").click()
        // start listening for a new window
        let newWindowPromise = app.waitForEvent("window");
        // click OK
        await (await getButtonByAction(dlg, "OK")).click()
        // the dialog should close
        await expect(dlg).toBeHidden()
        // wait until the window opens
        let newWindow = await newWindowPromise;
        // confirm that it's a Builder window
        await expect(newWindow).toBeView("builder");
        // close window
        await newWindow.close();
	});

    test("New project", async ({ app, builder }) => {
        // make a temporary folder to create the project in
        let folder = fs.mkdtempSync(path.join(os.tmpdir(), "psychopy-test-"))
        try {
            // click the ribbon button
            await clickBtn("new");
            // this should open a dialog asking whether to make a new project or a new experiment
            let dlg = builder.getByTestId("new-dlg")
            await expect(dlg, "New button should open a dialog to choose project or experiment").toBeVisible()
            // choose new project
            await dlg.getByTestId("new-project").click()
            // click OK
            await (await getButtonByAction(dlg, "OK")).click()
            // the dialog should close
            await expect(dlg).toBeHidden()
            // this should open the new project dialog
            let projectDlg = builder.locator(`dialog[data-testid="new-project-dlg"][open]`)
            await expect(projectDlg, "Choosing new project should open the new project dialog").toBeVisible()
            // get its OK button
            let okBtn = await getButtonByAction(projectDlg, "OK")
            // OK should start off disabled, as no values are filled in
            await expect(okBtn, "OK should be disabled until all fields are filled in").toBeDisabled()
            // fill in fields
            await projectDlg.getByTestId("project-name").fill("testProject")
            await projectDlg.getByTestId("experiment-name").fill("testExperiment")
            await projectDlg.getByTestId("project-folder").fill(folder)
            // OK should now be enabled
            await expect(okBtn, "OK should be enabled once all fields are valid").not.toBeDisabled()
            // start listening for a new window
            let newWindowPromise = app.waitForEvent("window");
            // click OK
            await okBtn.click()
            // the dialog should close
            await expect(projectDlg).toBeHidden()
            // wait until the window opens
            let newWindow = await newWindowPromise;
            // confirm that it's a Builder window
            await expect(newWindow).toBeView("builder");
            // close window
            await newWindow.close();
            // check that the project folder has been created with the expected structure
            let root = path.join(folder, "testProject")
            for (let subfolder of [
                "analysis",
                "data",
                "data/raw",
                "documentation",
                "ethics",
                "experiments",
                "experiments/testExperiment",
                "materials",
                "materials/stimuli",
                "preregistration",
                "reports"
            ]) {
                expect(
                    fs.statSync(path.join(root, subfolder), { throwIfNoEntry: false })?.isDirectory(),
                    `Project should contain folder ${subfolder}`
                ).toBe(true)
            }
            for (let file of [
                "README.md",
                "project_description.json",
                "data/data_description.json",
                "documentation/README.md"
            ]) {
                expect(
                    fs.existsSync(path.join(root, file)),
                    `Project should contain file ${file}`
                ).toBe(true)
            }
            // check that the experiment has been created, and saves data to the project's data folder
            let psyexp = path.join(root, "experiments", "testExperiment", "testExperiment.psyexp")
            expect(fs.existsSync(psyexp), "Project should contain the new experiment").toBe(true)
            expect(
                fs.readFileSync(psyexp, "utf8"),
                "New experiment should save data to the project's data/raw folder"
            ).toContain("data/raw")
        } finally {
            // remove temporary folder
            fs.rmSync(folder, { recursive: true, force: true })
        }
	});

    test("Undo/redo", async () => {
        // get the undo and redo buttons
        let undoBtn = await getButtonByAction(ribbon, "undo");
        let redoBtn = await getButtonByAction(ribbon, "redo");
        // get the indicator on the piloting toggle
        let indicator = (await getButtonByAction(ribbon, "togglePiloting")).locator(".indicator");
        // click the piloting toggle so that the experiment has a change
        await clickBtn("togglePiloting");
        // undo should be enabled, and redo disabled
        await expect(undoBtn).not.toBeDisabled();
        await expect(redoBtn).toBeDisabled();
        // get the value of the toggle button
        let finishedLeft = await indicator.evaluate(el => el.classList.contains("left"));
        // click the undo button
        await clickBtn("undo");
        // the piloting toggle should now have flipped (as the previous toggle is undone)
        if (finishedLeft) {
            await expect(indicator).not.toContainClass("left");
        } else {
            await expect(indicator).toContainClass("left");
        }
        // redo should be enabled
        await expect(redoBtn).not.toBeDisabled();
        // click the redo button
        await clickBtn("redo");
        // the piloting toggle should now have flipped (as the previous toggle is redone)
        if (finishedLeft) {
            await expect(indicator).toContainClass("left");
        } else {
            await expect(indicator).not.toContainClass("left");
        }
        // undo should once again be enabled, and redo disabled
        await expect(undoBtn).not.toBeDisabled();
        await expect(redoBtn).toBeDisabled();
    })

    test("Toggle piloting", async () => {
        // get the indicator on the switch button
        let indicator = (await getButtonByAction(ribbon, "togglePiloting")).locator(".indicator");
        // get the value of the toggle button
        let startedLeft = await indicator.evaluate(el => el.classList.contains("left"));
        // click the piloting toggle
        await clickBtn("togglePiloting");
        // has its value changed?
        if (startedLeft) {
            await expect(indicator).not.toContainClass("left");
        } else {
            await expect(indicator).toContainClass("left");
        }
    })
});