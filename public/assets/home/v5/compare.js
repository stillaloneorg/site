const comparison = document.querySelector(".ba input");
comparison.hidden = false;
comparison.addEventListener("input", () => {
  comparison.parentElement.style.setProperty("--pos", comparison.value + "%");
});
