// 🔥 FIREBASE IMPORTS
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js";
import { getFirestore, collection, query, where, getDocs, addDoc, updateDoc, doc, onSnapshot, deleteDoc } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";

// Firebase Config
const firebaseConfig = {
    apiKey: "AIzaSyC8ORk1I5Jsk2YdzbwuWVr4OAZ37JSQnBM",
    authDomain: "sales-tracker-3ef11.firebaseapp.com",
    projectId: "sales-tracker-3ef11"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let currentBranch = null;

// Master products from JSON
let masterProducts = [];
let branchSpecificPrices = new Map(); // Price overrides from coordinator
let currentEditId = null;

// ========================================
// HELPER FUNCTIONS
// ========================================
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ========================================
// CUSTOM MODAL FUNCTIONS
// ========================================
function showAlert(message, type = 'info') {
    return new Promise((resolve) => {
        const icons = {
            success: '<i class="fas fa-check-circle" style="color:#28a745; font-size:56px;"></i>',
            error: '<i class="fas fa-times-circle" style="color:#dc3545; font-size:56px;"></i>',
            warning: '<i class="fas fa-exclamation-triangle" style="color:#ffc107; font-size:56px;"></i>',
            info: '<i class="fas fa-info-circle" style="color:#17a2b8; font-size:56px;"></i>'
        };
        const titles = { success: 'Success!', error: 'Error!', warning: 'Warning!', info: 'Information' };
        
        const modal = document.createElement('div');
        modal.className = 'custom-modal';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom" style="text-align:center; padding:24px 20px 16px;">
                    ${icons[type]}
                    <h3 style="margin-top:12px;">${titles[type]}</h3>
                </div>
                <div class="modal-body-custom" style="padding:20px; text-align:center;">
                    <p>${message}</p>
                </div>
                <div class="modal-footer-custom" style="padding:16px 20px 24px; display:flex; justify-content:center;">
                    <button class="btn-primary-custom" style="padding:10px 30px;">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector('button').onclick = () => { modal.remove(); resolve(); };
    });
}

function showConfirm(message, title = 'Confirm Action') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'custom-modal';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom" style="text-align:center; padding:24px 20px 16px;">
                    <i class="fas fa-question-circle" style="color:#DF2E74; font-size:56px;"></i>
                    <h3 style="margin-top:12px;">${title}</h3>
                </div>
                <div class="modal-body-custom" style="padding:20px; text-align:center;">
                    <p>${message}</p>
                </div>
                <div class="modal-footer-custom" style="padding:16px 20px 24px; display:flex; gap:12px;">
                    <button class="btn-secondary-custom cancel-btn" style="flex:1; padding:10px;">Cancel</button>
                    <button class="btn-danger-custom confirm-btn" style="flex:1; padding:10px;">Confirm</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.querySelector('.confirm-btn').onclick = () => { modal.remove(); resolve(true); };
        modal.querySelector('.cancel-btn').onclick = () => { modal.remove(); resolve(false); };
    });
}

function showToast(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `custom-toast toast-${type}`;
    toast.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i> ${message}`;
    toast.style.cssText = `
        position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
        background: ${type === 'success' ? '#28a745' : type === 'error' ? '#dc3545' : type === 'warning' ? '#ffc107' : '#17a2b8'};
        color: ${type === 'warning' ? '#333' : 'white'}; padding: 12px 24px; border-radius: 50px;
        z-index: 10001; font-size: 14px; display: flex; align-items: center; gap: 8px;
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), duration);
}

// ========================================
// LOAD MASTER PRODUCTS FROM JSON
// ========================================
async function loadMasterProducts() {
    try {
        const response = await fetch(`../.js/json/products.json?v=${Date.now()}`);
        if (!response.ok) throw new Error('Failed to load products.json');
        const data = await response.json();
        masterProducts = Array.isArray(data) ? data : (data.products || []);
        console.log(`Loaded ${masterProducts.length} master products`);
        
        await loadPriceOverrides();
        renderProductDropdown();
        setupSearchableSelectEvents();
    } catch (error) {
        console.error('Error loading master products:', error);
        masterProducts = [];
    }
}

// Load price overrides from coordinator
async function loadPriceOverrides() {
    try {
        branchSpecificPrices.clear();
        
        const savedPrices = localStorage.getItem('toughmama_product_prices');
        if (savedPrices) {
            const globalOverrides = JSON.parse(savedPrices);
            for (const [sku, data] of Object.entries(globalOverrides)) {
                branchSpecificPrices.set(sku, data.currentPrice);
            }
        }
        
        if (currentBranch) {
            const savedBranchPrices = localStorage.getItem('toughmama_branch_prices');
            if (savedBranchPrices) {
                const branchOverrides = JSON.parse(savedBranchPrices);
                for (const [key, data] of Object.entries(branchOverrides)) {
                    if (data.branch === currentBranch) {
                        branchSpecificPrices.set(data.sku, data.price);
                    }
                }
            }
        }
        
        console.log(`Loaded ${branchSpecificPrices.size} price overrides`);
    } catch (error) {
        console.error('Error loading price overrides:', error);
    }
}

// Helper functions - prioritize ItemNo as primary identifier
function getProductItemNo(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    return product ? product.itemNo : sku;
}

function getProductSkuFromItemNo(itemNo) {
    const product = masterProducts.find(p => p.itemNo === itemNo);
    return product ? product.sku : itemNo;
}

function getProductDisplayName(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    if (product) {
        return product.name || sku;
    }
    return sku;
}

function getProductShortDesc(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    if (product && product.name) {
        return product.name.length > 60 ? product.name.substring(0, 60) + '...' : product.name;
    }
    return '';
}

function getEffectivePrice(sku) {
    if (branchSpecificPrices.has(sku)) {
        return branchSpecificPrices.get(sku);
    }
    const product = masterProducts.find(p => p.sku === sku);
    if (product) {
        return product.currentPrice || product.originalPrice || 0;
    }
    return 0;
}

function getProductOriginalPrice(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    return product ? (product.originalPrice || product.currentPrice || 0) : 0;
}

// ========================================
// SEARCHABLE DROPDOWN
// ========================================
function renderProductDropdown(filterText = '') {
    const dropdown = document.getElementById('productDropdown');
    if (!dropdown) return;
    
    let filteredProducts = [...masterProducts];
    
    if (filterText.trim() !== '') {
        const searchLower = filterText.toLowerCase();
        filteredProducts = filteredProducts.filter(product => 
            (product.itemNo && product.itemNo.toLowerCase().includes(searchLower)) ||
            (product.sku && product.sku.toLowerCase().includes(searchLower)) ||
            (product.name && product.name.toLowerCase().includes(searchLower))
        );
    }
    
    if (filteredProducts.length === 0) {
        dropdown.innerHTML = '<div class="no-results"><i class="fas fa-search"></i> No products found</div>';
        return;
    }
    
    dropdown.innerHTML = '';
    filteredProducts.forEach(product => {
        const effectivePrice = getEffectivePrice(product.sku);
        const originalPrice = getProductOriginalPrice(product.sku);
        const isPriceUpdated = effectivePrice !== originalPrice && originalPrice > 0;
        const itemNo = product.itemNo || product.sku;
        const sku = product.sku;
        const displayName = product.name || product.sku;
        
        const optionDiv = document.createElement('div');
        optionDiv.className = 'custom-select-option';
        optionDiv.innerHTML = `
            <div style="padding: 8px 0;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; flex-wrap: wrap;">
                    <div style="flex: 1;">
                        <div>
                            <strong style="font-size: 14px; color: #DF2E74;">${escapeHtml(itemNo)}</strong>
                            ${sku !== itemNo ? `<span style="font-size: 11px; color: #888; margin-left: 8px;">(${escapeHtml(sku)})</span>` : ''}
                        </div>
                        <div style="font-size: 12px; color: #555; margin-top: 4px;">${escapeHtml(displayName.substring(0, 80))}</div>
                    </div>
                    <div style="text-align: right; margin-left: 10px;">
                        <div>
                            <span style="font-weight: bold; color: #DF2E74; font-size: 15px;">₱${effectivePrice.toLocaleString()}</span>
                            ${isPriceUpdated ? `<span style="font-size: 10px; color: #28a745; margin-left: 5px;"><i class="fas fa-tag"></i></span>` : ''}
                        </div>
                        ${originalPrice !== effectivePrice ? `<div style="font-size: 10px; color: #999;"><s>₱${originalPrice.toLocaleString()}</s></div>` : ''}
                    </div>
                </div>
            </div>
        `;
        
        optionDiv.addEventListener('click', (function(skuParam, itemNoParam) {
            return function(e) {
                e.stopPropagation();
                selectProduct(skuParam, itemNoParam);
            };
        })(product.sku, itemNo));
        
        dropdown.appendChild(optionDiv);
    });
}

// When selecting product - Input shows the ITEM NO (not SKU)
function selectProduct(sku, itemNo) {
    const searchInput = document.getElementById('productSearchInput');
    const dropdown = document.getElementById('productDropdown');
    const displayItemNo = itemNo || sku;
    
    // Input shows the ITEM NO (e.g., RC.NTMMRC-15)
    searchInput.value = displayItemNo;
    // Store both SKU and ItemNo for reference
    document.getElementById('selectedProductModel').value = sku;
    document.getElementById('selectedProductItemNo').value = displayItemNo;
    
    // Show product details in preview panel
    const effectivePrice = getEffectivePrice(sku);
    const originalPrice = getProductOriginalPrice(sku);
    const previewDiv = document.getElementById('productDetailsPreview');
    const previewName = document.getElementById('previewProductName');
    const previewPrice = document.getElementById('previewProductPrice');
    const productName = getProductDisplayName(sku);
    
    if (previewName && previewPrice) {
        previewName.innerHTML = `
            <strong>${escapeHtml(displayItemNo)}</strong> ${sku !== displayItemNo ? `<span style="color:#888;">(${escapeHtml(sku)})</span>` : ''}<br>
            <span style="font-size: 12px; color: #555;">${escapeHtml(productName)}</span>
        `;
        previewPrice.innerHTML = `Price: <strong>₱${effectivePrice.toLocaleString()}</strong>${effectivePrice !== originalPrice ? ` <span style="color:#28a745;">(Updated from ₱${originalPrice.toLocaleString()})</span>` : ''}`;
        previewDiv.classList.add('show');
    }
    
    // CLOSE THE DROPDOWN
    dropdown.classList.remove('show');
    
    // Remove focus from input to prevent dropdown from reopening immediately
    searchInput.blur();
    
    // Auto-focus on quantity field
    setTimeout(() => {
        const qtyField = document.getElementById('stockQuantity');
        if (qtyField) qtyField.focus();
    }, 100);
}

function setupSearchableSelectEvents() {
    const searchInput = document.getElementById('productSearchInput');
    const dropdown = document.getElementById('productDropdown');
    
    if (!searchInput) return;
    
    let justSelected = false;
    
    searchInput.addEventListener('focus', () => {
        if (justSelected) {
            justSelected = false;
            return;
        }
        renderProductDropdown(searchInput.value);
        dropdown.classList.add('show');
    });
    
    searchInput.addEventListener('input', (e) => {
        renderProductDropdown(e.target.value);
        dropdown.classList.add('show');
        if (e.target.value === '') {
            document.getElementById('selectedProductModel').value = '';
            document.getElementById('selectedProductItemNo').value = '';
            document.getElementById('productDetailsPreview').classList.remove('show');
        }
    });
    
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
            dropdown.classList.remove('show');
        }
    });
    
    dropdown.addEventListener('click', (e) => {
        e.stopPropagation();
    });
    
    dropdown.addEventListener('click', (e) => {
        const option = e.target.closest('.custom-select-option');
        if (option) {
            justSelected = true;
        }
    });
}

// ========================================
// CLEAR SELECTION
// ========================================
function clearProductSelection() {
    const searchInput = document.getElementById('productSearchInput');
    const selectedModel = document.getElementById('selectedProductModel');
    const selectedItemNo = document.getElementById('selectedProductItemNo');
    const previewDiv = document.getElementById('productDetailsPreview');
    
    if (searchInput) searchInput.value = '';
    if (selectedModel) selectedModel.value = '';
    if (selectedItemNo) selectedItemNo.value = '';
    if (previewDiv) previewDiv.classList.remove('show');
}

// ========================================
// LOAD USER INFO
// ========================================
async function loadUserInfo() {
    try {
        const q = query(collection(db, "users"), where("uid", "==", currentUser.uid));
        const snap = await getDocs(q);
        
        if (!snap.empty) {
            const userData = snap.docs[0].data();
            currentBranch = userData.branch;
            const branchNameElement = document.getElementById("branchName");
            if (branchNameElement) {
                branchNameElement.innerText = currentBranch || "No Branch";
            }
        }
    } catch (e) {
        console.error("Error loading user info:", e);
    }
}

// ========================================
// LOAD INVENTORY - Show ItemNo as primary
// ========================================
function loadInventory() {
    if (!currentUser) return;
    
    const q = query(collection(db, "inventory"), where("userId", "==", currentUser.uid));
    
    onSnapshot(q, (snapshot) => {
        const tbody = document.getElementById("inventoryTbody");
        if (!tbody) return;
        
        if (snapshot.empty) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No inventory records yet. Add your first stock!</td></tr>';
            updateStats([]);
            return;
        }
        
        const inventoryItems = [];
        tbody.innerHTML = "";
        
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            const sku = data.productModel;
            const itemNo = getProductItemNo(sku);
            const effectivePrice = getEffectivePrice(sku);
            const stockStatus = getStockStatus(data.quantity, data.reorderPoint);
            const lastUpdated = data.lastUpdated ? new Date(data.lastUpdated.toDate()).toLocaleDateString() : 'N/A';
            const shortDesc = getProductShortDesc(sku);
            
            inventoryItems.push(data);
            
            tbody.innerHTML += `
                <tr>
                    <td>
                        <strong>${escapeHtml(itemNo)}</strong>
                        ${sku !== itemNo ? `<br><span style="font-size: 11px; color: #888;">SKU: ${escapeHtml(sku)}</span>` : ''}
                        ${shortDesc ? `<br><span style="font-size: 11px; color: #555;">${escapeHtml(shortDesc)}</span>` : ''}
                    </td>
                    <td><strong>${data.quantity}</strong></td>
                    <td>${data.reorderPoint || 5}</td>
                    <td><span class="stock-badge ${stockStatus.class}">${stockStatus.text}</span></td>
                    <td>₱${effectivePrice.toLocaleString()}</td>
                    <td>${lastUpdated}</td>
                    <td>
                        <button class="edit-btn" onclick="openEditModal('${docSnap.id}', '${escapeHtml(itemNo)}', ${data.quantity}, ${data.reorderPoint || 5})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="delete-btn" onclick="deleteInventoryItem('${docSnap.id}')">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </td>
                </tr>
            `;
        });
        
        updateStats(inventoryItems);
    });
}

function getStockStatus(quantity, reorderPoint) {
    if (quantity <= 0) {
        return { text: "OUT OF STOCK", class: "out-of-stock" };
    } else if (quantity <= (reorderPoint || 5)) {
        return { text: "LOW STOCK", class: "low-stock" };
    } else {
        return { text: "IN STOCK", class: "in-stock" };
    }
}

function updateStats(inventoryItems) {
    const totalProducts = inventoryItems.length;
    let lowStockCount = 0;
    let totalValue = 0;
    
    inventoryItems.forEach(item => {
        if (item.quantity <= (item.reorderPoint || 5)) {
            lowStockCount++;
        }
        const price = getEffectivePrice(item.productModel);
        totalValue += item.quantity * price;
    });
    
    document.getElementById("totalProducts").textContent = totalProducts;
    document.getElementById("lowStockCount").textContent = lowStockCount;
    document.getElementById("totalValue").textContent = `₱${totalValue.toLocaleString()}`;
}

// ========================================
// UPDATE STOCK - FIXED: ADD to existing stock instead of overwriting
// ========================================
window.updateStock = async function() {
    const sku = document.getElementById("selectedProductModel").value;
    const quantityToAdd = parseInt(document.getElementById("stockQuantity").value);
    const reorderPoint = parseInt(document.getElementById("reorderPoint").value) || 5;
    
    if (!sku) {
        await showAlert("Please select a product from the dropdown", "warning");
        return;
    }
    
    if (isNaN(quantityToAdd) || quantityToAdd <= 0) {
        await showAlert("Please enter a valid quantity (greater than 0)", "warning");
        return;
    }
    
    const button = event.target;
    const originalText = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding stock...';
    button.disabled = true;
    
    try {
        const q = query(
            collection(db, "inventory"),
            where("userId", "==", currentUser.uid),
            where("productModel", "==", sku)
        );
        
        const snapshot = await getDocs(q);
        const effectivePrice = getEffectivePrice(sku);
        const itemNo = getProductItemNo(sku);
        
        if (snapshot.empty) {
            // No existing inventory - create new entry
            await addDoc(collection(db, "inventory"), {
                userId: currentUser.uid,
                productModel: sku,
                quantity: quantityToAdd,
                reorderPoint: reorderPoint,
                lastUpdated: new Date(),
                price: effectivePrice
            });
            await showToast(`${quantityToAdd} x ${itemNo} added to inventory!`, "success");
        } else {
            // Existing inventory - ADD to current stock (not overwrite)
            const docId = snapshot.docs[0].id;
            const currentData = snapshot.docs[0].data();
            const currentStock = currentData.quantity || 0;
            const newStock = currentStock + quantityToAdd;
            
            await updateDoc(doc(db, "inventory", docId), {
                quantity: newStock,
                reorderPoint: reorderPoint,
                lastUpdated: new Date(),
                price: effectivePrice
            });
            await showToast(`Added ${quantityToAdd} to ${itemNo}. New stock: ${newStock}`, "success");
        }
        
        // Clear form
        document.getElementById("stockQuantity").value = "";
        clearProductSelection();
        
    } catch (e) {
        console.error("Error updating stock:", e);
        await showAlert("Failed to update stock: " + e.message, "error");
    } finally {
        button.innerHTML = originalText;
        button.disabled = false;
    }
};

// ========================================
// DELETE INVENTORY ITEM
// ========================================
window.deleteInventoryItem = async function(id) {
    const confirmed = await showConfirm("Are you sure you want to delete this inventory item?", "Delete Inventory");
    if (!confirmed) return;
    
    try {
        await deleteDoc(doc(db, "inventory", id));
        await showToast("Inventory item deleted successfully!", "success");
    } catch (e) {
        console.error("Error deleting inventory:", e);
        await showAlert("Failed to delete inventory item", "error");
    }
};

// ========================================
// EDIT MODAL FUNCTIONS
// ========================================
window.openEditModal = function(id, productItemNo, quantity, reorderPoint) {
    currentEditId = id;
    document.getElementById("editProductName").value = productItemNo;
    document.getElementById("editQuantity").value = quantity;
    document.getElementById("editReorderPoint").value = reorderPoint;
    document.getElementById("editModal").style.display = "flex";
};

window.closeModal = function() {
    document.getElementById("editModal").style.display = "none";
    currentEditId = null;
};

window.saveEdit = async function() {
    if (!currentEditId) return;
    
    const quantity = parseInt(document.getElementById("editQuantity").value);
    const reorderPoint = parseInt(document.getElementById("editReorderPoint").value);
    
    if (isNaN(quantity) || quantity < 0) {
        await showAlert("Please enter a valid quantity", "warning");
        return;
    }
    
    try {
        await updateDoc(doc(db, "inventory", currentEditId), {
            quantity: quantity,
            reorderPoint: reorderPoint,
            lastUpdated: new Date()
        });
        
        await showToast("Stock updated successfully!", "success");
        closeModal();
    } catch (e) {
        console.error("Error updating stock:", e);
        await showAlert("Failed to update stock", "error");
    }
};

// ========================================
// TOGGLE MENU & LOGOUT
// ========================================
window.toggleMenu = () => {
    const sidebar = document.getElementById("sidebar");
    if (sidebar) {
        sidebar.classList.toggle("hidden");
    }
};

window.logout = async () => {
    try {
        await signOut(auth);
        window.location.href = "../index.html";
    } catch (e) {
        console.error("Logout error:", e);
    }
};

// Close sidebar when clicking outside
document.addEventListener("click", function(e) {
    const sidebar = document.getElementById("sidebar");
    const menuBtn = document.querySelector(".menuBtn");
    
    if (sidebar && !sidebar.classList.contains("hidden")) {
        if (!sidebar.contains(e.target) && menuBtn && !menuBtn.contains(e.target)) {
            sidebar.classList.add("hidden");
        }
    }
});

// ========================================
// AUTH STATE
// ========================================
onAuthStateChanged(auth, async (user) => {
    if (!user && !window.location.pathname.includes("index.html")) {
        window.location.href = "../index.html";
        return;
    }
    
    if (user) {
        currentUser = user;
        await loadUserInfo();
        await loadMasterProducts();
        loadInventory();
    }
});

console.log("Inventory.js loaded - Stock now ADDS to existing inventory instead of overwriting");