(function () {
  "use strict";
  var root = document.querySelector(".document-page");
  if (!root) return;
  document.documentElement.classList.add("js-document");
  var $ = function (id) { return document.getElementById(id); };
  var reader = $("doc"), scan = $("scanPane"), frame = $("scanFrame");
  var address = $("addrCode"), status = $("copyStatus");
  var canonical = document.querySelector('link[rel="canonical"]').href;
  var phone = window.matchMedia("(max-width:820px)"), source = $("src");
  if (source) source.open = !phone.matches;
  var mode = reader ? reader.className.replace("doc m-", "") : "original";
  var zoom = 1, rotation = 0, page = scan.dataset.page, returnFocus;
  var links = Array.from(root.querySelectorAll("[data-scan-page]"));
  var templates = Array.from(root.querySelectorAll("[data-scan-template]"));
  function setAddress(fragment) { address.textContent = canonical + fragment; }
  function select(element) {
    var range = document.createRange(); range.selectNodeContents(element);
    var selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    element.focus();
  }
  async function copy(text, element, fragment) {
    try {
      await navigator.clipboard.writeText(text);
      if (fragment) status.textContent = "Link copied · #" + fragment;
    } catch (_) {
      select(element); status.textContent = "Select and copy this address.";
    }
  }
  $("addrCopy").addEventListener("click", function () { copy(address.textContent, address, location.hash.slice(1)); });
  root.querySelectorAll("[data-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      copy(button.dataset.copy, button.parentElement.querySelector("code"));
    });
  });
  root.querySelectorAll("[data-line-link]").forEach(function (link) {
    link.addEventListener("click", function () {
      setAddress("#" + link.dataset.lineLink);
      copy(address.textContent, address, link.dataset.lineLink);
    });
  });
  function transform() {
    var image = frame.querySelector(".scan-image");
    if (image) {
      var canvas = image.parentElement;
      if (!canvas.classList.contains("scan-canvas")) {
        canvas = document.createElement("div"); canvas.className = "scan-canvas";
        image.replaceWith(canvas); canvas.append(image);
      }
      var width = Math.max(1, frame.clientWidth - 32) * zoom;
      var height = width * (image.naturalHeight || 1414) / (image.naturalWidth || 1000);
      canvas.style.width = (rotation % 180 ? height : width) + "px";
      canvas.style.height = (rotation % 180 ? width : height) + "px";
      image.style.width = width + "px"; image.style.height = height + "px";
      image.style.transform = "translate(-50%,-50%) rotate(" + rotation + "deg)";
    }
    $("zVal").textContent = Math.round(zoom * 100) + "%";
  }
  function imageErrors() {
    frame.querySelectorAll("img").forEach(function (image) {
      function failed() { image.hidden = true; var gap = frame.querySelector(".scan-error"); if (gap) gap.hidden = false; }
      image.addEventListener("error", failed);
      image.addEventListener("load", transform);
      if (image.complete && !image.naturalWidth) failed();
    });
  }
  root.querySelectorAll(".th img").forEach(function (image) {
    image.addEventListener("error", function () { image.hidden = true; });
  });
  function pageUrl(value) {
    var url = new URL(location.href); url.searchParams.set("page", value);
    return url.pathname + url.search + url.hash;
  }
  function showPage(value) {
    var index = links.findIndex(function (link) { return link.dataset.scanPage === value; });
    if (index < 0) return;
    if (page !== value) {
      var template = templates.find(function (item) { return item.dataset.scanTemplate === value; });
      frame.replaceChildren(template.content.cloneNode(true)); page = value; scan.dataset.page = value;
      zoom = 1; rotation = 0; imageErrors(); transform();
    }
    links.forEach(function (link) {
      if (link.dataset.scanPage === value) link.setAttribute("aria-current", "true"); else link.removeAttribute("aria-current");
    });
    $("pgLabel").replaceChildren(document.createTextNode(value + " "));
    var total = document.createElement("span"); total.textContent = "of " + links.length; $("pgLabel").append(total);
    $("scanId").textContent = value; $("sheetTitle").textContent = "Scan " + value;
    $("pgPrev").href = pageUrl(links[Math.max(0, index - 1)].dataset.scanPage);
    $("pgNext").href = pageUrl(links[Math.min(links.length - 1, index + 1)].dataset.scanPage);
    history.replaceState(null, "", pageUrl(value));
  }
  function step(direction) {
    var index = links.findIndex(function (link) { return link.dataset.scanPage === page; });
    showPage(links[Math.max(0, Math.min(links.length - 1, index + direction))].dataset.scanPage);
  }
  links.forEach(function (link) { link.addEventListener("click", function (event) { event.preventDefault(); showPage(link.dataset.scanPage); }); });
  $("pgPrev").addEventListener("click", function (event) { event.preventDefault(); step(-1); });
  $("pgNext").addEventListener("click", function (event) { event.preventDefault(); step(1); });
  $("zIn").addEventListener("click", function () { zoom = Math.min(3, zoom + .25); transform(); });
  $("zOut").addEventListener("click", function () { zoom = Math.max(.5, zoom - .25); transform(); });
  $("rot").addEventListener("click", function () { rotation = (rotation + 90) % 360; transform(); });
  function closeSheet() {
    if (!scan.classList.contains("sheet-open")) return;
    scan.classList.remove("sheet-open"); scan.removeAttribute("role"); scan.removeAttribute("aria-modal");
    scan.removeAttribute("aria-labelledby"); $("scanBackdrop").hidden = true;
    document.body.style.overflow = "";
    if (returnFocus) returnFocus.focus();
    returnFocus = undefined;
  }
  function openSheet() {
    if (!phone.matches || scan.classList.contains("holder-only")) { scan.scrollIntoView({ block: "nearest" }); return; }
    returnFocus = document.activeElement;
    scan.classList.add("sheet-open"); scan.setAttribute("role", "dialog"); scan.setAttribute("aria-modal", "true");
    scan.setAttribute("aria-labelledby", "sheetTitle"); $("scanBackdrop").hidden = false;
    document.body.style.overflow = "hidden"; $("scanClose").focus();
    transform();
  }
  $("openScan").hidden = scan.classList.contains("holder-only"); $("openScan").addEventListener("click", openSheet);
  $("scanClose").addEventListener("click", closeSheet); $("scanBackdrop").addEventListener("click", closeSheet);
  scan.addEventListener("keydown", function (event) {
    if (!scan.classList.contains("sheet-open")) return;
    if (event.key === "Escape") { event.preventDefault(); closeSheet(); }
    if (event.key === "Tab") {
      var focusable = Array.from(scan.querySelectorAll('a[href],button:not(:disabled),[tabindex="0"]')).filter(function (el) { return el.getClientRects().length; });
      var first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });
  phone.addEventListener("change", function () { if (!phone.matches) closeSheet(); });
  window.addEventListener("resize", transform);
  root.querySelectorAll("[data-see-scan]").forEach(function (link) {
    link.addEventListener("click", function (event) { event.preventDefault(); showPage(link.dataset.seeScan); openSheet(); });
  });
  function hashPage() {
    setAddress(location.hash);
    var match = /^#(p\d{3,})(?:-l\d+)?$/.exec(location.hash); if (match) showPage(match[1]);
  }
  window.addEventListener("hashchange", hashPage); hashPage(); imageErrors();
  if (reader && "IntersectionObserver" in window) {
    var follows = new IntersectionObserver(function (entries) {
      entries.filter(function (entry) { return entry.isIntersecting; }).forEach(function (entry) { showPage(entry.target.dataset.readingPage); });
    }, { rootMargin: "-140px 0px -60% 0px" });
    reader.querySelectorAll("[data-reading-page]").forEach(function (section) { follows.observe(section); });
  }
  if (!reader) return;
  var input = $("findIn"), hits = [], current = 0;
  function clearHits() {
    reader.querySelectorAll("mark.hit").forEach(function (mark) { mark.replaceWith(document.createTextNode(mark.textContent)); }); reader.normalize();
  }
  function selectHit(index, scroll) {
    if (!hits.length) { $("findN").textContent = input.value ? "none" : ""; return; }
    hits.forEach(function (hit) { hit.classList.remove("cur"); });
    current = (index + hits.length) % hits.length; hits[current].classList.add("cur");
    $("findN").textContent = (current + 1) + " of " + hits.length;
    if (scroll) hits[current].scrollIntoView({ block: "center" });
  }
  function find() {
    clearHits(); hits = [];
    var query = input.value.toLocaleLowerCase();
    if (!query) { $("findN").textContent = ""; return; }
    var walker = document.createTreeWalker(reader, NodeFilter.SHOW_TEXT, { acceptNode: function (node) {
      return node.parentElement.closest(".ln-t") && node.parentElement.getClientRects().length ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    } });
    var nodes = [], node; while ((node = walker.nextNode())) nodes.push(node);
    nodes.forEach(function (node) {
      var text = node.textContent, folded = text.toLocaleLowerCase(), start = 0, index;
      var fragment = document.createDocumentFragment();
      while ((index = folded.indexOf(query, start)) !== -1) {
        fragment.append(document.createTextNode(text.slice(start, index)));
        var mark = document.createElement("mark"); mark.className = "hit"; mark.textContent = text.slice(index, index + query.length);
        fragment.append(mark); hits.push(mark); start = index + query.length;
      }
      if (start) { fragment.append(document.createTextNode(text.slice(start))); node.replaceWith(fragment); }
    });
    selectHit(0, false);
  }
  input.addEventListener("input", find);
  input.addEventListener("keydown", function (event) { if (event.key === "Enter") { event.preventDefault(); selectHit(current + (event.shiftKey ? -1 : 1), true); } });
  $("rawSw").addEventListener("change", find);
  root.querySelectorAll("[data-reader-mode]").forEach(function (link) {
    link.addEventListener("click", function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault(); mode = link.dataset.readerMode; reader.className = "doc m-" + mode;
      root.querySelectorAll("[data-reader-mode]").forEach(function (item) { if (item === link) item.setAttribute("aria-current", "true"); else item.removeAttribute("aria-current"); });
      var url = new URL(location.href); url.searchParams.set("view", mode); history.replaceState(null, "", url.pathname + url.search + url.hash); find();
    });
  });
})();
