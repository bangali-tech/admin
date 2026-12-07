// =====================================================
// Bangali Tech - Admin Panel (script.js)
// শুধু অ্যাডমিন জিমেইল দিয়ে ঢুকলে প্রোডাক্ট যোগ/এডিট/ডিলিট করা যাবে
// =====================================================

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
    getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
    getFirestore, collection, addDoc, doc, setDoc, deleteDoc, getDocs, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// 👇 অ্যাডমিন জিমেইল (Firestore Rules-এও একই জিমেইল থাকতে হবে)
const ADMIN_EMAIL = "ahnafmahmud831@gmail.com";

// 👇 Cloudinary
const CLOUD_NAME = "udbqvd86";
const UPLOAD_PRESET = "bangali_products";

const firebaseConfig = {
    apiKey: "AIzaSyClKCk_oy7Xdh22SUD0HaGl6eC1l8xV5x4",
    authDomain: "bangali-tech.firebaseapp.com",
    projectId: "bangali-tech",
    storageBucket: "bangali-tech.firebasestorage.app",
    messagingSenderId: "517817211225",
    appId: "1:517817211225:web:8511bb68f3ba5fec0d9448"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

const CATEGORIES = [
    ["laptops", "💻 Laptop"],
    ["monitors", "🖥️ Monitor"],
    ["pc-accessories", "🖱️ PC Accessories"],
    ["desktop-pc", "🖥️ Desktop PC"],
    ["gaming-accessories", "🎮 Gaming Accessories"],
    ["mobile-tablet", "📱 Mobile & Tablet"],
    ["audio-video", "🎧 Audio & Video"],
    ["networking", "📡 Networking"],
    ["storage", "💾 Storage & Drives"],
    ["printers", "🖨️ Printers & Scanners"],
    ["power-ups", "⚡ Power & UPS"],
    ["cables", "🔌 Cables & Adapters"]
];

const appEl = document.getElementById("app");
const whoName = document.getElementById("who-name");
const logoutBtn = document.getElementById("logout-btn");

let products = [];        // লিস্টে দেখানো প্রোডাক্ট
let editingId = null;     // এডিট চলছে কিনা
let editingImages = [];   // এডিটের সময় আগের ছবি
let pickedFiles = [];     // নতুন বেছে নেওয়া ছবি

function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
}
function taka(n) { return "৳ " + Number(n || 0).toLocaleString("en-US"); }
function thumb(url, w = 160) {
    return url && url.includes("/upload/") ? url.replace("/upload/", `/upload/w_${w},q_auto,f_auto/`) : url;
}
function catLabel(slug) {
    const c = CATEGORIES.find((x) => x[0] === slug);
    return c ? c[1] : slug;
}

// ---------- স্ক্রিন ----------
function showLogin() {
    whoName.textContent = "";
    logoutBtn.style.display = "none";
    appEl.innerHTML = `
        <div class="card center">
            <p>অ্যাডমিন পেজে ঢুকতে গুগল দিয়ে সাইন ইন করুন।</p>
            <button class="primary" id="login-btn">গুগল দিয়ে সাইন ইন</button>
        </div>`;
    document.getElementById("login-btn").addEventListener("click", async () => {
        try { await signInWithPopup(auth, provider); }
        catch (e) {
            if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
                alert("সাইন ইন করা যায়নি: " + e.code);
            }
        }
    });
}

function showNotAdmin(user) {
    whoName.textContent = user.email;
    logoutBtn.style.display = "inline-block";
    appEl.innerHTML = `
        <div class="card center">
            <p>দুঃখিত, <b>${esc(user.email)}</b> এই পেজের অ্যাডমিন না।</p>
            <p style="font-size:15px">অ্যাডমিন জিমেইল দিয়ে সাইন ইন করুন।</p>
        </div>`;
}

function showAdmin(user) {
    whoName.textContent = user.displayName || user.email;
    logoutBtn.style.display = "inline-block";

    appEl.innerHTML = `
        <div class="card">
            <h2 id="form-title">নতুন প্রোডাক্ট যোগ করুন</h2>
            <div class="grid">
                <div class="full">
                    <label>প্রোডাক্টের নাম *</label>
                    <input type="text" id="f-name" placeholder="যেমন: HP Pavilion 15 Core i5 12th Gen">
                </div>
                <div>
                    <label>ক্যাটাগরি *</label>
                    <select id="f-category">
                        ${CATEGORIES.map(([s, l]) => `<option value="${s}">${l}</option>`).join("")}
                    </select>
                </div>
                <div>
                    <label>দাম (টাকা) *</label>
                    <input type="number" id="f-price" min="0" placeholder="65000">
                </div>
                <div>
                    <label>স্টক (কয়টা আছে) *</label>
                    <input type="number" id="f-stock" min="0" value="1">
                </div>
                <div>
                    <label>ছবি *</label>
                    <input type="file" id="f-images" accept="image/*" multiple>
                    <div class="hint">একসাথে একাধিক ছবি বাছতে পারবেন। প্রথম ছবিটা মূল ছবি হবে।</div>
                </div>
                <div>
                    <label>আগের দাম (ঐচ্ছিক)</label>
                    <input type="number" id="f-old" min="0" placeholder="যেমন: 70000">
                    <div class="hint">দিলে পুরনো দাম কাটা আর ডিসকাউন্ট % দেখাবে</div>
                </div>
                <div style="display:flex;align-items:center;gap:8px;padding-top:26px">
                    <input type="checkbox" id="f-hot" style="width:20px;height:20px">
                    <label for="f-hot" style="margin:0">🔥 হট ডিলে রাখুন</label>
                </div>
                <div class="full">
                    <div class="previews" id="previews"></div>
                </div>
                <div class="full">
                    <label>বিবরণ</label>
                    <textarea id="f-desc" placeholder="প্রোডাক্ট সম্পর্কে কয়েক লাইন"></textarea>
                </div>
                <div class="full">
                    <label>স্পেসিফিকেশন (প্রতি লাইনে একটা)</label>
                    <textarea id="f-specs" placeholder="Processor: Intel Core i5-1235U&#10;RAM: 16GB DDR4&#10;Storage: 512GB SSD"></textarea>
                </div>
            </div>
            <div class="actions">
                <button class="primary" id="save-btn">সেভ করুন</button>
                <button class="ghost" id="cancel-btn" style="display:none">এডিট বাতিল</button>
                <span id="status"></span>
            </div>
        </div>

        <div class="card">
            <h2>সব প্রোডাক্ট <span id="count" style="color:#6b7c97;font-size:16px"></span></h2>
            <div id="list"><p class="empty">লোড হচ্ছে...</p></div>
        </div>`;

    document.getElementById("f-images").addEventListener("change", onPickImages);
    document.getElementById("save-btn").addEventListener("click", saveProduct);
    document.getElementById("cancel-btn").addEventListener("click", resetForm);
    loadList();
}

// ---------- ছবি ----------
function onPickImages(e) {
    pickedFiles = Array.from(e.target.files);
    renderPreviews();
}

function renderPreviews() {
    const box = document.getElementById("previews");
    if (!box) return;
    if (pickedFiles.length) {
        box.innerHTML = pickedFiles.map((f) => `<img src="${URL.createObjectURL(f)}" alt="">`).join("");
    } else if (editingImages.length) {
        box.innerHTML = editingImages.map((u) => `<img src="${esc(thumb(u))}" alt="">`).join("")
            + `<div class="hint" style="align-self:center">বর্তমান ছবি। নতুন ছবি বাছলে এগুলো বদলে যাবে।</div>`;
    } else {
        box.innerHTML = "";
    }
}

async function uploadImage(file) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("upload_preset", UPLOAD_PRESET);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
        method: "POST", body: fd
    });
    const data = await res.json();
    if (!res.ok || !data.secure_url) {
        throw new Error((data.error && data.error.message) || "ছবি আপলোড হয়নি");
    }
    return data.secure_url;
}

// ---------- সেভ ----------
function setStatus(msg, type = "") {
    const s = document.getElementById("status");
    if (!s) return;
    s.textContent = msg;
    s.className = type;
}

async function saveProduct() {
    const name = document.getElementById("f-name").value.trim();
    const price = Number(document.getElementById("f-price").value);
    const stock = Number(document.getElementById("f-stock").value);
    const category = document.getElementById("f-category").value;
    const oldPrice = Number(document.getElementById("f-old").value) || 0;
    const hotDeal = document.getElementById("f-hot").checked;
    const description = document.getElementById("f-desc").value.trim();
    const specs = document.getElementById("f-specs").value
        .split("\n").map((l) => l.trim()).filter(Boolean);

    if (!name) return setStatus("প্রোডাক্টের নাম দিন", "err");
    if (!(price > 0)) return setStatus("সঠিক দাম দিন", "err");
    if (!(stock >= 0)) return setStatus("সঠিক স্টক দিন", "err");
    if (!pickedFiles.length && !editingImages.length) return setStatus("কমপক্ষে একটা ছবি দিন", "err");

    const btn = document.getElementById("save-btn");
    btn.disabled = true;

    try {
        let images = editingImages;
        if (pickedFiles.length) {
            images = [];
            for (let i = 0; i < pickedFiles.length; i++) {
                setStatus(`ছবি আপলোড হচ্ছে (${i + 1}/${pickedFiles.length})...`);
                images.push(await uploadImage(pickedFiles[i]));
            }
        }

        setStatus("সেভ হচ্ছে...");
        const data = { name, price, oldPrice, hotDeal, stock, category, description, specs, images, updatedAt: serverTimestamp() };

        if (editingId) {
            await setDoc(doc(db, "products", editingId), data, { merge: true });
        } else {
            data.createdAt = serverTimestamp();
            await addDoc(collection(db, "products"), data);
        }

        resetForm();
        setStatus("✓ সেভ হয়েছে", "ok");
        await loadList();
    } catch (e) {
        console.error(e);
        setStatus("সমস্যা হয়েছে: " + (e.code || e.message), "err");
    } finally {
        btn.disabled = false;
    }
}

function resetForm() {
    editingId = null;
    editingImages = [];
    pickedFiles = [];
    document.getElementById("form-title").textContent = "নতুন প্রোডাক্ট যোগ করুন";
    document.getElementById("cancel-btn").style.display = "none";
    ["f-name", "f-price", "f-desc", "f-specs"].forEach((id) => (document.getElementById(id).value = ""));
    document.getElementById("f-stock").value = 1;
    document.getElementById("f-old").value = "";
    document.getElementById("f-hot").checked = false;
    document.getElementById("f-images").value = "";
    setStatus("");
    renderPreviews();
}

// ---------- লিস্ট / এডিট / ডিলিট ----------
async function loadList() {
    const list = document.getElementById("list");
    try {
        const snap = await getDocs(collection(db, "products"));
        products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        products.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    } catch (e) {
        console.error(e);
        list.innerHTML = `<p class="empty">লিস্ট লোড হয়নি: ${esc(e.code || e.message)}</p>`;
        return;
    }

    document.getElementById("count").textContent = `(${products.length})`;

    if (!products.length) {
        list.innerHTML = `<p class="empty">এখনো কোনো প্রোডাক্ট নেই। ওপরের ফর্ম দিয়ে প্রথমটা যোগ করুন।</p>`;
        return;
    }

    list.innerHTML = `
        <div style="overflow-x:auto">
        <table>
            <thead><tr><th></th><th>নাম</th><th>ক্যাটাগরি</th><th>দাম</th><th>স্টক</th><th></th></tr></thead>
            <tbody>
                ${products.map((p) => `
                    <tr>
                        <td>${p.images && p.images[0] ? `<img src="${esc(thumb(p.images[0], 120))}" alt="">` : ""}</td>
                        <td>${esc(p.name)}</td>
                        <td>${esc(catLabel(p.category))}</td>
                        <td>${taka(p.price)}</td>
                        <td>${p.stock ?? 0}</td>
                        <td><div class="row-actions">
                            <button class="ghost" data-edit="${esc(p.id)}">এডিট</button>
                            <button class="danger" data-del="${esc(p.id)}">ডিলিট</button>
                        </div></td>
                    </tr>`).join("")}
            </tbody>
        </table>
        </div>`;

    list.querySelectorAll("[data-edit]").forEach((b) =>
        b.addEventListener("click", () => startEdit(b.dataset.edit)));
    list.querySelectorAll("[data-del]").forEach((b) =>
        b.addEventListener("click", () => removeProduct(b.dataset.del)));
}

function startEdit(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    editingId = id;
    editingImages = p.images || [];
    pickedFiles = [];
    document.getElementById("form-title").textContent = "প্রোডাক্ট এডিট করুন";
    document.getElementById("cancel-btn").style.display = "inline-block";
    document.getElementById("f-name").value = p.name || "";
    document.getElementById("f-category").value = p.category || CATEGORIES[0][0];
    document.getElementById("f-price").value = p.price ?? "";
    document.getElementById("f-stock").value = p.stock ?? 0;
    document.getElementById("f-old").value = p.oldPrice || "";
    document.getElementById("f-hot").checked = !!p.hotDeal;
    document.getElementById("f-desc").value = p.description || "";
    document.getElementById("f-specs").value = (p.specs || []).join("\n");
    document.getElementById("f-images").value = "";
    setStatus("");
    renderPreviews();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function removeProduct(id) {
    const p = products.find((x) => x.id === id);
    if (!p || !confirm(`"${p.name}" ডিলিট করবেন?`)) return;
    try {
        await deleteDoc(doc(db, "products", id));
        if (editingId === id) resetForm();
        await loadList();
    } catch (e) {
        alert("ডিলিট হয়নি: " + (e.code || e.message));
    }
}

// ---------- লগ ইন স্ট্যাটাস ----------
logoutBtn.addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, (user) => {
    if (!user) return showLogin();
    if (user.email === ADMIN_EMAIL) showAdmin(user);
    else showNotAdmin(user);
});
