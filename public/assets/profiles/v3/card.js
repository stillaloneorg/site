// The profile card's Copy link and Share. Both stay hidden without this script; the other choices are plain links.
const tools = document.querySelector("[data-card-link]");
const status = tools.querySelector("[role=status]");
const copy = tools.querySelector("[data-copy]");
const share = tools.querySelector("[data-share]");
copy.hidden = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(tools.dataset.cardLink);
    status.textContent = "Copied.";
  } catch {
    status.textContent = tools.dataset.cardLink;
  }
});
if (share && navigator.canShare?.({ files: [new File([""], "card.png", { type: "image/png" })] })) {
  let file;
  share.hidden = false;
  share.addEventListener("click", async () => {
    try {
      if (!file) {
        status.textContent = "Making the picture.";
        const response = await fetch(share.dataset.share);
        if (!response.ok) throw new Error();
        file = new File([await response.blob()], share.dataset.name, { type: "image/png" });
      }
      status.textContent = "";
      await navigator.share({ files: [file], text: tools.dataset.text + " " + tools.dataset.cardLink });
    } catch (error) {
      // A slow picture can outlast the browser's permission to open its share sheet; the second press has the file.
      status.textContent = error.name === "AbortError" ? "" : file ? "The picture is ready. Press Share again." : "Not available right now. Try again in a minute.";
    }
  });
}
