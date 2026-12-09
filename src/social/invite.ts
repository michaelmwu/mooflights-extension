// A website can hand off only navigation. Joining always requires confirmation
// on a trusted extension page and a server-side eligibility check.
if (!chrome.extension.inIncognitoContext) {
  const opener = document.querySelector<HTMLButtonElement>("[data-open-mooflights]");
  if (opener) {
    opener.hidden = false;
    opener.addEventListener("click", (event) => {
      if (event.isTrusted) void chrome.runtime.sendMessage({ command: "social:open", fragment: location.hash });
    });
  }
}
