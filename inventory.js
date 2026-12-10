/* Hardcoding date for consistency of expiration dates */
const TODAY = "2026-12-10";
const HOUSEHOLD = ["Arthur", "Carlo", "Nick"];
const UNITS = ["piece", "lb", "oz", "gram", "gal", "box", "bag", "can", "bottle", "container"];
const UNITS_PLURAL = { piece: "pieces", lb: "lbs", oz: "oz", gram: "grams", gal: "gals", box: "boxes", bag: "bags", can: "cans", bottle: "bottles", container: "containers" };
const EXPIRING_SOON = 2;

/* Sample inventory data */
const inventory = [
    { name: "Milk", quantity: 1, unit: "gal", location: "Fridge", owner: "", expiration: "2026-12-08", shareable: true },
    { name: "Eggs", quantity: 9, unit: "piece", location: "Fridge", owner: "", expiration: "2026-12-11", shareable: true },
    { name: "Bananas", quantity: 3, unit: "piece", location: "Pantry", owner: "Arthur", expiration: "2026-12-12", shareable: true },
    { name: "Ground beef", quantity: 1, unit: "lb", location: "Fridge", owner: "Nick", expiration: "2026-12-11", shareable: false },
    { name: "Chilis leftovers", quantity: 1, unit: "container", location: "Fridge", owner: "Carlo", expiration: "2026-12-13", shareable: false },
    { name: "Protein shakes", quantity: 4, unit: "bottle", location: "Fridge", owner: "Carlo", expiration: "2026-12-30", shareable: false },
    { name: "Spaghetti pasta", quantity: 2, unit: "box", location: "Pantry", owner: "", expiration: "2027-08-01", shareable: true },
    { name: "Jasmine rice", quantity: 5, unit: "lb", location: "Pantry", owner: "", expiration: "2027-09-01", shareable: true },
    { name: "Ice cream", quantity: 1, unit: "container", location: "Freezer", owner: "Arthur", expiration: "2027-02-01", shareable: false },
];

const LOCATIONS = ["Fridge", "Freezer", "Pantry"];
const SORT_LABELS = { expiration: "Expiring soon", az: "A → Z", za: "Z → A" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

let selectedLocation = "All";
let sortMode = "expiration";
let editingItem = null;
let pendingRemoval = null;

const $ = (id) => document.getElementById(id);
const inventoryList = $("inventoryList");
const searchInput = $("searchInput");
const sortPopover = $("sortPopover");

function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null) element.textContent = text;
    return element;
}

/* Date functions */
function dayNumber(dateString) {
    const [y, m, d] = dateString.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 86400000;
}
function daysUntil(dateString) {
    return dayNumber(dateString) - dayNumber(TODAY);
}
function shortDate(dateString) {
    const [y, m, d] = dateString.split("-").map(Number);
    const sameYear = y === Number(TODAY.slice(0, 4));
    return MONTHS[m - 1] + " " + d + (sameYear ? "" : ", " + y);
}

/* Unit functions */
function unitLabel(item) {
    if (item.quantity !== 1 && UNITS_PLURAL[item.unit]) return UNITS_PLURAL[item.unit];
    return item.unit;
}
function amountText(item) {
    const unit = unitLabel(item);
    return item.quantity + (unit ? " " + unit : "");
}

/* Expiration functions */
function expirationElement(item) {
    const days = daysUntil(item.expiration);
    if (days < 0) {
        const badge = makeElement("span", "ExpirationLabel expired");
        badge.append("Expired " + shortDate(item.expiration));
        return badge;
    }
    if (days <= EXPIRING_SOON) {
        const text = days === 0 ? "Expires today" : days === 1 ? "Expires tomorrow" : "Expires in " + days + " days";
        const badge = makeElement("span", "ExpirationLabel soon");
        badge.append(text);
        return badge;
    }
    return makeElement("span", null, "Expires " + shortDate(item.expiration));
}

/* Inventory functions */
function byName(a, b) {
    return a.name.localeCompare(b.name);
}

function getVisibleItems() {
    const query = searchInput.value.trim().toLowerCase();
    const items = inventory.filter(
        (item) =>
            (selectedLocation === "All" || item.location === selectedLocation) &&
            item.name.toLowerCase().includes(query),
    );
    if (sortMode === "az") items.sort(byName);
    else if (sortMode === "za") items.sort((a, b) => byName(b, a));
    else items.sort((a, b) => a.expiration.localeCompare(b.expiration) || byName(a, b));
    return items;
}

function makeStepper(item) {
    const stepper = makeElement("div", "Stepper");
    const minus = makeElement("button", null, "−");
    minus.setAttribute("aria-label", "One less " + item.name);
    const qty = makeElement("div", "Qty");
    qty.appendChild(makeElement("span", "QtyNum", item.quantity));
    const unit = unitLabel(item);
    if (unit) qty.appendChild(makeElement("span", "QtyUnit", unit));
    const plus = makeElement("button", null, "+");
    plus.setAttribute("aria-label", "One more " + item.name);

    minus.addEventListener("click", function (event) {
        event.stopPropagation(); // don't also open Edit Item
        if (item.quantity <= 1) askToRemove(item);
        else {
            item.quantity -= 1;
            renderList();
        }
    });
    plus.addEventListener("click", function (event) {
        event.stopPropagation();
        item.quantity += 1;
        renderList();
    });
    stepper.append(minus, qty, plus);
    return stepper;
}

function makeRow(item) {
    const row = makeElement("li", "InventoryRow");
    row.tabIndex = 0;

    const info = makeElement("div");
    info.appendChild(makeElement("h2", null, item.name));
    const sub = makeElement("p", "RowSub");
    const parts = [expirationElement(item), makeElement("span", "OwnerLabel", item.owner || "Shared")];
    sub.appendChild(expirationElement(item));
    sub.appendChild(makeElement("span", "OwnerLabel", item.owner || "Shared"));
    if (selectedLocation === "All") sub.appendChild(makeElement("span", null, item.location));

    info.appendChild(sub);
    row.append(info, makeStepper(item));
    row.addEventListener("click", () => openSheet(item));
    row.addEventListener("keydown", function (event) {
        if (event.key === "Enter") openSheet(item);
    });
    return row;
}

function renderCounts() {
    document.querySelectorAll(".LocationTab").forEach(function (tab) {
        const location = tab.dataset.location;
        const count = location === "All" ? inventory.length : inventory.filter((i) => i.location === location).length;
        tab.querySelector(".TabCount").textContent = " " + count;
    });
}

function renderList() {
    renderCounts();
    const items = getVisibleItems();
    inventoryList.innerHTML = "";
    if (items.length === 0) {
        const where = selectedLocation === "All" ? "your inventory" : "the " + selectedLocation;
        const message = searchInput.value.trim() ? "No matches in " + where + "." : "Nothing in " + where + " yet.";
        inventoryList.appendChild(makeElement("p", "EmptyMessage", message));
        return;
    }
    for (const item of items) inventoryList.appendChild(makeRow(item));
}

/* Sort functions */
$("sortButton").addEventListener("click", function () {
    sortPopover.hidden = !sortPopover.hidden;
    this.classList.toggle("active", !sortPopover.hidden);
});
document.addEventListener("click", function (event) {
    if (!event.target.closest(".Popover, .SortButton")) {
        sortPopover.hidden = true;
        $("sortButton").classList.remove("active");
    }
});
sortPopover.querySelectorAll("button").forEach(function (button) {
    button.addEventListener("click", function () {
        sortMode = button.dataset.sort;
        sortPopover.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === button));
        $("sortLabel").textContent = SORT_LABELS[sortMode];
        sortPopover.hidden = true;
        $("sortButton").classList.remove("active");
        renderList();
    });
});

searchInput.addEventListener("input", renderList);

/* Location tabs */
document.querySelectorAll(".LocationTab").forEach(function (tab) {
    tab.addEventListener("click", function () {
        selectedLocation = tab.dataset.location;
        document.querySelectorAll(".LocationTab").forEach((t) => t.classList.toggle("active", t === tab));
        renderList();
    });
});

/* Add/Edit Items */
UNITS.forEach((u) => $("itemUnit").appendChild(new Option(u, u)));
$("itemOwner").appendChild(new Option("Shared (everyone)", ""));
HOUSEHOLD.forEach((name) => $("itemOwner").appendChild(new Option(name, name)));

function updateShareRow() {
    $("addShareable").closest("label").hidden = $("itemOwner").value === "";
}
$("itemOwner").addEventListener("change", updateShareRow);

function clearErrors() {
    ["name", "quantity", "date"].forEach(function (key) {
        $(key + "Error").hidden = true;
        $(key + "Field").classList.remove("Invalid");
    });
}

function openSheet(item) {
    editingItem = item || null;
    clearErrors();
    $("addTitle").textContent = item ? "Edit Item" : "Add Item";
    $("itemRemove").hidden = !item;
    $("addform").querySelector('button[type="submit"]').textContent = item ? "Save Changes" : "Add Item";
    $("addName").value = item ? item.name : "";
    $("addQuantity").value = item ? item.quantity : 1;
    $("itemUnit").value = item ? item.unit : "count";
    $("addLocation").value = item ? item.location : selectedLocation === "All" ? "Fridge" : selectedLocation;
    $("itemOwner").value = item ? item.owner : "";
    $("addExpiration").value = item ? item.expiration : "";
    $("addShareable").checked = item ? item.shareable : false;
    updateShareRow();
    $("addMenuOverlay").hidden = false;
}

function closeSheet() {
    $("addMenuOverlay").hidden = true;
}

function showError(key) {
    $(key + "Error").hidden = false;
    $(key + "Field").classList.add("Invalid");
}

$("addButton").addEventListener("click", () => openSheet(null));
$("addButton").addEventListener("keydown", function (event) {
    if (event.key === "Enter") openSheet(null);
});
$("addCancel").addEventListener("click", closeSheet);
$("itemRemove").addEventListener("click", function () {
    closeSheet();
    askToRemove(editingItem);
});

$("addform").addEventListener("submit", function (event) {
    event.preventDefault();
    clearErrors();
    const name = $("addName").value.trim();
    const quantity = parseInt($("addQuantity").value);
    const expiration = $("addExpiration").value;
    let ok = true;
    if (!name) { showError("name"); ok = false; }
    if (!quantity || quantity < 1) { showError("quantity"); ok = false; }
    if (!expiration) { showError("date"); ok = false; }
    if (!ok) return;

    const owner = $("itemOwner").value;
    const values = {
        name,
        quantity,
        unit: $("itemUnit").value,
        location: $("addLocation").value,
        owner,
        expiration,
        shareable: owner === "" ? true : $("addShareable").checked,
    };
    if (editingItem) Object.assign(editingItem, values);
    else inventory.push(values);
    closeSheet();
    renderList();
});

/* Remove functions */
function askToRemove(item) {
    pendingRemoval = item;
    $("confirmTitle").textContent = "Remove " + item.name + "?";
    $("confirmMessage").textContent =
        amountText(item) + " of " + item.name.toLowerCase() + " will be removed from the " + item.location + " for everyone in the house.";
    $("confirmMenuOverlay").hidden = false;
}

$("confirmCancel").addEventListener("click", () => ($("confirmMenuOverlay").hidden = true));
$("confirmRemove").addEventListener("click", function () {
    const index = inventory.indexOf(pendingRemoval);
    if (index >= 0) inventory.splice(index, 1);
    $("confirmMenuOverlay").hidden = true;
    renderList();
});
renderList();
