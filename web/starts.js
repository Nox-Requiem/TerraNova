/* What a new board starts with, and the ready-made lists for bringing out an app.
   Checked against Google's and Microsoft's own pages in December 2026. */
const LANES = [["To-Do"], ["Doing"], ["Done", "done"], ["Daydream", "dream"]];
const OLD_TAGS = {"Google Play": "#5fb98a", "Microsoft Store": "#6aa5e8", "Fix": "#d9786c", "Idea": "#b592dc"};
const LISTS = {
  play: {n: "Google Play release", tag: "Google Play", color: "#5fb98a", cards: [
    ["Build a signed app bundle (.aab)", "Google Play takes an .aab for new apps, not an .apk. Keep the signing key somewhere safe, with a copy.", ["Raise versionCode", "Build the .aab", "Try it on a real phone"]],
    ["Check the target API level", "Google asks for a recent Android version, and raises it every year.\nhttps://developer.android.com/google/play/requirements/target-sdk"],
    ["Take out the app's own updater", "An app from Google Play may only be updated by Google Play.", ["No downloads of a new version", "Remove REQUEST_INSTALL_PACKAGES", "Ask for no permission the app doesn't need"]],
    ["Put a privacy policy online", "It needs a web address of its own, also when the app collects nothing."],
    ["Write the store listing", "", ["Name, up to 30 letters", "Short description, up to 80", "Full description, up to 4,000"]],
    ["Make the store pictures", "https://support.google.com/googleplay/android-developer/answer/9866151", ["Icon, 512 × 512 PNG", "Feature graphic, 1024 × 500, not see-through", "At least 2 screenshots; 4 or more is better"]],
    ["Fill in App content in the Play Console", "", ["Data safety", "Content rating", "Target audience", "Ads", "How reviewers can sign in, if they need to"]],
    ["Closed test with 12 testers", "For personal accounts made after 13 November 2023: at least 12 people who stay opted in for 14 days in a row.\nhttps://support.google.com/googleplay/android-developer/answer/14151465", ["Make the list of testers", "Send them the link", "Wait 14 days", "Write down what they said"]],
    ["Apply for production, then release", "The button appears in the Play Console after the closed test."]]},
  store: {n: "Microsoft Store release", tag: "Microsoft Store", color: "#6aa5e8", cards: [
    ["Open a Microsoft developer account", "Free for individuals. Once is enough for all your apps.\nhttps://learn.microsoft.com/windows/apps/publish/get-started"],
    ["Reserve the app's name", "In Partner Center. Do this early: a name can only be taken once."],
    ["Pack the app as MSIX", "The Store signs an MSIX for you, free. An EXE or MSI installer needs a certificate you pay for.\nhttps://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options", ["Use the identity from Partner Center", "Icons in every size", "Install it and try it on this PC"]],
    ["Turn off the app's own updates", "The Store updates it. The app's folder can't be written to either, so check that nothing is saved there."],
    ["Run the Windows App Certification Kit", "It comes with the Windows SDK, and finds most of what the Store would refuse."],
    ["Write the listing and make the pictures", "", ["Description", "Screenshots", "Logo", "Search words"]],
    ["Privacy policy and age rating", "", ["Web address of the privacy policy", "Age rating questions"]],
    ["Send it in for certification", "Leave a note for the testers if something needs explaining."]]}};
