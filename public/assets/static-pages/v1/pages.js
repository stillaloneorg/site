const copy = document.querySelector("[data-copy-line]");
if (copy) copy.hidden = false;

document.addEventListener("click", async (event) => {
  const link = event.target.closest("a[data-film]");
  if (link) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const frame = document.createElement("iframe");
    frame.title = link.dataset.title;
    frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen = true;
    frame.src = "https://www.youtube-nocookie.com/embed/" + link.dataset.film + "?autoplay=1";

    const fallback = document.createElement("a");
    fallback.href = link.href;
    fallback.textContent = "Watch on YouTube";
    link.closest("figure").querySelector("figcaption span").replaceWith(fallback);
    link.replaceWith(frame);
    frame.focus();
  }

  if (copy && event.target.closest("[data-copy-line]") === copy) {
    const line = document.getElementById("line");
    const status = document.getElementById("copy-status");
    try {
      await navigator.clipboard.writeText(line.value);
      status.textContent = "Copied.";
    } catch {
      line.focus();
      line.select();
      status.textContent = "Select the line and copy it.";
    }
  }
});
