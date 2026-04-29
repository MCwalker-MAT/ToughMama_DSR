// 🔥 FIREBASE IMPORTS
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    sendEmailVerification,
    sendPasswordResetEmail,
    updatePassword
} from "https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js";

import {
    getFirestore,
    collection,
    addDoc,
    query,
    where,
    onSnapshot,
    deleteDoc,
    doc,
    getDocs,
    updateDoc
} from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";

// 🔥 CONFIG
const firebaseConfig = {
    apiKey: "AIzaSyC8ORk1I5Jsk2YdzbwuWVr4OAZ37JSQnBM",
    authDomain: "sales-tracker-3ef11.firebaseapp.com",
    projectId: "sales-tracker-3ef11"
};

// INIT
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;

// Master products for display
let masterProducts = [];
let branchSpecificPrices = new Map();

// ========================================
// INVENTORY DROPDOWN VARIABLES
// ========================================
let userInventoryItems = [];
let inventoryMap = new Map();

// ========================================
// CUSTOM MODAL SYSTEM
// ========================================

window.showAlert = function(message, type = 'info') {
    return new Promise((resolve) => {
        const icons = {
            success: '<i class="fas fa-check-circle icon-success"></i>',
            error: '<i class="fas fa-times-circle icon-error"></i>',
            warning: '<i class="fas fa-exclamation-triangle icon-warning"></i>',
            info: '<i class="fas fa-info-circle icon-info"></i>'
        };
        
        const titles = {
            success: 'Success!',
            error: 'Error!',
            warning: 'Warning!',
            info: 'Information'
        };
        
        const modal = document.createElement('div');
        modal.className = 'custom-modal';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom">
                    ${icons[type]}
                    <h3>${titles[type]}</h3>
                </div>
                <div class="modal-body-custom">
                    <p>${message}</p>
                </div>
                <div class="modal-footer-custom">
                    <button class="btn-primary-custom">OK</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        const okBtn = modal.querySelector('button');
        okBtn.onclick = () => {
            modal.remove();
            resolve();
        };
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
                resolve();
            }
        });
    });
};

window.showConfirm = function(message, title = 'Confirm Action') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'custom-modal confirmation-dialog';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom">
                    <i class="fas fa-question-circle icon-question"></i>
                    <h3>${title}</h3>
                </div>
                <div class="modal-body-custom">
                    <i class="fas fa-exclamation-triangle" style="font-size: 50px; color: #ffc107;"></i>
                    <p style="margin-top: 15px;">${message}</p>
                </div>
                <div class="modal-footer-custom">
                    <button class="btn-secondary-custom cancel-btn">Cancel</button>
                    <button class="btn-danger-custom confirm-btn">Confirm</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        const confirmBtn = modal.querySelector('.confirm-btn');
        const cancelBtn = modal.querySelector('.cancel-btn');
        
        confirmBtn.onclick = () => {
            modal.remove();
            resolve(true);
        };
        
        cancelBtn.onclick = () => {
            modal.remove();
            resolve(false);
        };
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
                resolve(false);
            }
        });
    });
};

window.showPrompt = function(message, defaultValue = '') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'custom-modal';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom">
                    <i class="fas fa-edit icon-info"></i>
                    <h3>Input Required</h3>
                </div>
                <div class="modal-body-custom">
                    <p>${message}</p>
                    <input type="text" class="prompt-input" id="promptInput" value="${defaultValue}" placeholder="Type here...">
                </div>
                <div class="modal-footer-custom">
                    <button class="btn-secondary-custom cancel-btn">Cancel</button>
                    <button class="btn-primary-custom confirm-btn">OK</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        const input = modal.querySelector('#promptInput');
        const confirmBtn = modal.querySelector('.confirm-btn');
        const cancelBtn = modal.querySelector('.cancel-btn');
        
        input.focus();
        input.select();
        
        confirmBtn.onclick = () => {
            const value = input.value.trim();
            modal.remove();
            resolve(value || null);
        };
        
        cancelBtn.onclick = () => {
            modal.remove();
            resolve(null);
        };
        
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                const value = input.value.trim();
                modal.remove();
                resolve(value || null);
            }
        });
        
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.remove();
                resolve(null);
            }
        });
    });
};

window.showToast = function(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `custom-toast toast-${type}`;
    
    const icons = {
        success: '<i class="fas fa-check-circle"></i>',
        error: '<i class="fas fa-exclamation-circle"></i>',
        warning: '<i class="fas fa-exclamation-triangle"></i>',
        info: '<i class="fas fa-info-circle"></i>'
    };
    
    toast.innerHTML = `${icons[type]} ${message}`;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideUpModal 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, duration);
};

let currentLoadingOverlay = null;

window.showLoading = function(message = 'Loading...') {
    if (currentLoadingOverlay) {
        currentLoadingOverlay.remove();
    }
    
    currentLoadingOverlay = document.createElement('div');
    currentLoadingOverlay.className = 'loading-overlay';
    currentLoadingOverlay.innerHTML = `
        <div class="loading-spinner"></div>
        <div class="loading-text">${message}</div>
    `;
    document.body.appendChild(currentLoadingOverlay);
};

window.hideLoading = function() {
    if (currentLoadingOverlay) {
        currentLoadingOverlay.remove();
        currentLoadingOverlay = null;
    }
};

// ========================================
// LOAD MASTER PRODUCTS
// ========================================
async function loadMasterProducts() {
    try {
        const response = await fetch(`./.js/json/products.json?v=${Date.now()}`);
        if (!response.ok) throw new Error('Failed to load products.json');
        const data = await response.json();
        masterProducts = Array.isArray(data) ? data : (data.products || []);
        console.log(`Loaded ${masterProducts.length} master products`);
        
        await loadPriceOverrides();
    } catch (error) {
        console.error('Error loading master products:', error);
        masterProducts = [];
    }
}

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
    } catch (error) {
        console.error('Error loading price overrides:', error);
    }
}

function getProductItemNo(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    return product ? product.itemNo : sku;
}

function getProductDisplayName(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    if (product) {
        return product.name || sku;
    }
    return sku;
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

// ========================================
// LOAD USER INVENTORY (ONLY PRODUCTS WITH STOCK > 0)
// ========================================
async function loadUserInventoryForDropdown() {
    if (!currentUser) return;
    
    try {
        const q = query(
            collection(db, "inventory"),
            where("userId", "==", currentUser.uid)
        );
        
        const snapshot = await getDocs(q);
        userInventoryItems = [];
        inventoryMap.clear();
        
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            const quantity = data.quantity || 0;
            const productModel = data.productModel;
            
            if (quantity > 0) {
                const price = data.price || getEffectivePrice(productModel);
                userInventoryItems.push({
                    productModel: productModel,
                    quantity: quantity,
                    reorderPoint: data.reorderPoint || 5,
                    inventoryDocId: docSnap.id,
                    price: price
                });
                inventoryMap.set(productModel, { 
                    quantity: quantity, 
                    reorderPoint: data.reorderPoint || 5, 
                    docId: docSnap.id,
                    price: price
                });
            }
        });
        
        console.log(`Loaded ${userInventoryItems.length} inventory items with stock > 0`);
        renderProductDropdown();
        setupSearchableSelectEvents();
        
    } catch (e) {
        console.error("Error loading inventory for dropdown:", e);
    }
}

// ========================================
// SEARCHABLE PRODUCT DROPDOWN RENDERING
// ========================================
function renderProductDropdown(filterText = '') {
    const dropdown = document.getElementById('productDropdown');
    if (!dropdown) return;
    
    let filteredItems = [...userInventoryItems];
    
    if (filterText.trim() !== '') {
        const searchLower = filterText.toLowerCase();
        filteredItems = filteredItems.filter(item => 
            item.productModel.toLowerCase().includes(searchLower) ||
            getProductDisplayName(item.productModel).toLowerCase().includes(searchLower) ||
            getProductItemNo(item.productModel).toLowerCase().includes(searchLower)
        );
    }
    
    if (filteredItems.length === 0) {
        if (userInventoryItems.length === 0) {
            dropdown.innerHTML = '<div class="no-results"><i class="fas fa-box-open"></i> No products in inventory. Please add stock first via Delivery/P.O.</div>';
        } else {
            dropdown.innerHTML = '<div class="no-results"><i class="fas fa-search"></i> No matching products found</div>';
        }
        return;
    }
    
    dropdown.innerHTML = '';
    filteredItems.forEach(item => {
        const displayName = getProductDisplayName(item.productModel);
        const itemNo = getProductItemNo(item.productModel);
        const stockStatus = item.quantity <= 5 ? 'lowstock' : 'instock';
        const statusText = item.quantity <= 5 ? `⚠️ Low Stock (${item.quantity} left)` : `✓ In Stock (${item.quantity})`;
        const statusClass = item.quantity <= 5 ? 'product-lowstock' : '';
        const isPriceUpdated = item.price !== getEffectivePrice(item.productModel);
        
        const optionDiv = document.createElement('div');
        optionDiv.className = 'custom-select-option';
        optionDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;">
                <div style="flex: 1;">
                    <strong>${itemNo}</strong>
                    <div style="font-size: 12px; color: #555; margin-top: 2px;">${displayName.substring(0, 60)}</div>
                </div>
                <div style="text-align: right; margin-left: 10px;">
                    <div>
                        <span style="font-weight: bold; color: #DF2E74;">₱${item.price.toLocaleString()}</span>
                        ${isPriceUpdated ? `<span style="font-size: 10px; color: #28a745; margin-left: 5px;"><i class="fas fa-tag"></i> Updated</span>` : ''}
                    </div>
                    <div class="product-stock-info ${statusClass}" style="font-size: 11px;">${statusText}</div>
                </div>
            </div>
        `;
        optionDiv.addEventListener('click', () => {
            selectInventoryProduct(item.productModel, item.price);
        });
        dropdown.appendChild(optionDiv);
    });
}

function selectInventoryProduct(productModel, price) {
    const searchInput = document.getElementById('productSearchInput');
    const itemNo = getProductItemNo(productModel);
    searchInput.value = itemNo;
    document.getElementById('selectedProductModel').value = productModel;
    document.getElementById('selectedProductPrice').value = price;
    
    const dropdown = document.getElementById('productDropdown');
    dropdown.classList.remove('show');
}

function setupSearchableSelectEvents() {
    const searchInput = document.getElementById('productSearchInput');
    const dropdown = document.getElementById('productDropdown');
    
    if (!searchInput) return;
    
    searchInput.addEventListener('focus', () => {
        renderProductDropdown(searchInput.value);
        dropdown.classList.add('show');
    });
    
    searchInput.addEventListener('input', (e) => {
        renderProductDropdown(e.target.value);
        dropdown.classList.add('show');
        if (e.target.value === '') {
            document.getElementById('selectedProductModel').value = '';
            document.getElementById('selectedProductPrice').value = '';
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
}

function clearProductSelection() {
    const searchInput = document.getElementById('productSearchInput');
    const selectedModel = document.getElementById('selectedProductModel');
    const selectedPrice = document.getElementById('selectedProductPrice');
    
    if (searchInput) searchInput.value = '';
    if (selectedModel) selectedModel.value = '';
    if (selectedPrice) selectedPrice.value = '';
}

// ========================================
// INVENTORY MANAGEMENT FUNCTIONS
// ========================================

async function updateInventoryDeduct(productModel, quantity) {
    const inventoryData = inventoryMap.get(productModel);
    if (!inventoryData) {
        await showAlert(`Product ${productModel} not found in your inventory!`, 'error');
        return false;
    }
    
    if (inventoryData.quantity < quantity) {
        await showAlert(`Insufficient stock! Current stock for ${productModel} is ${inventoryData.quantity}.`, 'error');
        return false;
    }
    
    const newStock = inventoryData.quantity - quantity;
    
    try {
        const inventoryRef = doc(db, "inventory", inventoryData.docId);
        await updateDoc(inventoryRef, {
            quantity: newStock,
            lastUpdated: new Date()
        });
        
        inventoryMap.set(productModel, { ...inventoryData, quantity: newStock });
        
        const itemIndex = userInventoryItems.findIndex(i => i.productModel === productModel);
        if (itemIndex !== -1) {
            if (newStock > 0) {
                userInventoryItems[itemIndex].quantity = newStock;
            } else {
                userInventoryItems.splice(itemIndex, 1);
                if (document.getElementById('selectedProductModel').value === productModel) {
                    clearProductSelection();
                }
            }
        }
        
        const dropdown = document.getElementById('productDropdown');
        const searchInput = document.getElementById('productSearchInput');
        if (dropdown && dropdown.classList.contains('show')) {
            renderProductDropdown(searchInput ? searchInput.value : '');
        }
        
        if (newStock <= 5 && newStock > 0) {
            showToast(`⚠️ Low stock: ${getProductItemNo(productModel)} only ${newStock} left!`, 'warning');
        } else if (newStock <= 0) {
            showToast(`⚠️ OUT OF STOCK: ${getProductItemNo(productModel)}`, 'error');
        }
        
        return true;
    } catch (e) {
        console.error("Error updating inventory:", e);
        await showAlert("Failed to update inventory: " + e.message, 'error');
        return false;
    }
}

async function updateInventoryOnEdit(productModel, oldQuantity, newQuantity) {
    const inventoryData = inventoryMap.get(productModel);
    if (!inventoryData) {
        await loadUserInventoryForDropdown();
        const reloadedData = inventoryMap.get(productModel);
        if (!reloadedData) {
            await showAlert(`Inventory not found for ${productModel}`, 'error');
            return false;
        }
        return updateInventoryOnEdit(productModel, oldQuantity, newQuantity);
    }
    
    let currentStock = inventoryData.quantity;
    currentStock += oldQuantity;
    currentStock -= newQuantity;
    
    if (currentStock < 0) {
        await showAlert(`Insufficient stock! Cannot update sale.`, 'error');
        return false;
    }
    
    try {
        const inventoryRef = doc(db, "inventory", inventoryData.docId);
        await updateDoc(inventoryRef, {
            quantity: currentStock,
            lastUpdated: new Date()
        });
        
        inventoryMap.set(productModel, { ...inventoryData, quantity: currentStock });
        
        const itemIndex = userInventoryItems.findIndex(i => i.productModel === productModel);
        if (itemIndex !== -1) {
            if (currentStock > 0) {
                userInventoryItems[itemIndex].quantity = currentStock;
            } else {
                userInventoryItems.splice(itemIndex, 1);
            }
        } else if (currentStock > 0) {
            userInventoryItems.push({
                productModel: productModel,
                quantity: currentStock,
                reorderPoint: inventoryData.reorderPoint,
                inventoryDocId: inventoryData.docId,
                price: inventoryData.price
            });
        }
        
        const dropdown = document.getElementById('productDropdown');
        const searchInput = document.getElementById('productSearchInput');
        if (dropdown && dropdown.classList.contains('show')) {
            renderProductDropdown(searchInput ? searchInput.value : '');
        }
        
        return true;
    } catch (e) {
        console.error("Error updating inventory on edit:", e);
        return false;
    }
}

async function updateInventoryAddBack(productModel, quantity) {
    const inventoryData = inventoryMap.get(productModel);
    
    if (!inventoryData) {
        try {
            const effectivePrice = getEffectivePrice(productModel);
            await addDoc(collection(db, "inventory"), {
                userId: currentUser.uid,
                productModel: productModel,
                quantity: quantity,
                reorderPoint: 5,
                lastUpdated: new Date(),
                price: effectivePrice
            });
            await loadUserInventoryForDropdown();
        } catch (e) {
            console.error("Error creating inventory:", e);
        }
        return true;
    }
    
    const newStock = inventoryData.quantity + quantity;
    try {
        const inventoryRef = doc(db, "inventory", inventoryData.docId);
        await updateDoc(inventoryRef, {
            quantity: newStock,
            lastUpdated: new Date()
        });
        
        inventoryMap.set(productModel, { ...inventoryData, quantity: newStock });
        
        const itemIndex = userInventoryItems.findIndex(i => i.productModel === productModel);
        if (itemIndex !== -1) {
            userInventoryItems[itemIndex].quantity = newStock;
        } else {
            userInventoryItems.push({
                productModel: productModel,
                quantity: newStock,
                reorderPoint: inventoryData.reorderPoint,
                inventoryDocId: inventoryData.docId,
                price: inventoryData.price
            });
        }
        
        const dropdown = document.getElementById('productDropdown');
        const searchInput = document.getElementById('productSearchInput');
        if (dropdown && dropdown.classList.contains('show')) {
            renderProductDropdown(searchInput ? searchInput.value : '');
        }
        
        return true;
    } catch (e) {
        console.error("Error adding back inventory:", e);
        return false;
    }
}

// ========================================
// ADD SALE
// ========================================
window.addSale = async function() {
    const date = document.getElementById("date").value;
    const selectedModel = document.getElementById("selectedProductModel").value;
    const selectedPrice = parseFloat(document.getElementById("selectedProductPrice").value);
    let qtyVal = parseInt(document.getElementById("qty").value);
    
    if (!date) {
        await showAlert("Please select a date", "warning");
        return;
    }
    if (!selectedModel) {
        await showAlert("Please select a product from inventory", "warning");
        return;
    }
    if (isNaN(qtyVal) || qtyVal < 1) {
        qtyVal = 1;
        document.getElementById("qty").value = "1";
    }
    
    const button = event.target;
    const originalText = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding...';
    button.disabled = true;
    
    try {
        const grossAdd = selectedPrice * 0.80 * qtyVal;
        
        const inventorySuccess = await updateInventoryDeduct(selectedModel, qtyVal);
        if (!inventorySuccess) {
            button.innerHTML = originalText;
            button.disabled = false;
            return;
        }
        
        const q = query(
            collection(db, "sales"),
            where("userId", "==", currentUser.uid),
            where("date", "==", date),
            where("model", "==", selectedModel)
        );
        
        const snapshot = await getDocs(q);
        
        if (!snapshot.empty) {
            let docSnap = snapshot.docs[0];
            let old = docSnap.data();
            await updateDoc(doc(db, "sales", docSnap.id), {
                qty: old.qty + qtyVal,
                gross: old.gross + grossAdd
            });
        } else {
            await addDoc(collection(db, "sales"), {
                userId: currentUser.uid,
                date: date,
                model: selectedModel,
                qty: qtyVal,
                srp: selectedPrice,
                gross: grossAdd
            });
        }
        
        clearProductSelection();
        document.getElementById("qty").value = "1";
        document.getElementById("qty").focus();
        
        showToast(`✓ Sold ${qtyVal} x ${getProductItemNo(selectedModel)}`, "success");
        
    } catch(e) {
        console.error("Error:", e);
        await showAlert("Failed to add sale: " + e.message, "error");
    } finally {
        button.innerHTML = originalText;
        button.disabled = false;
    }
};

// ✏️ EDIT SALE
window.editSale = async function(id, currentModel, currentQty, currentDate, currentGross) {
    const newQty = await showPrompt(`Edit quantity for ${getProductItemNo(currentModel)} (Current: ${currentQty})`, currentQty.toString());
    
    if (!newQty) return;
    
    const newQtyNum = parseInt(newQty);
    if (isNaN(newQtyNum) || newQtyNum < 0) {
        await showAlert("Please enter a valid quantity", "warning");
        return;
    }
    
    if (newQtyNum === currentQty) {
        await showToast("No changes made", "info");
        return;
    }
    
    showLoading("Updating sale and inventory...");
    
    try {
        const price = getEffectivePrice(currentModel);
        const newGross = price * 0.80 * newQtyNum;
        
        const inventorySuccess = await updateInventoryOnEdit(currentModel, currentQty, newQtyNum);
        if (!inventorySuccess) {
            hideLoading();
            return;
        }
        
        const saleRef = doc(db, "sales", id);
        await updateDoc(saleRef, {
            qty: newQtyNum,
            gross: newGross
        });
        
        hideLoading();
        await showToast(`✓ Sale updated! ${getProductItemNo(currentModel)}: ${currentQty} → ${newQtyNum}`, "success");
        
    } catch(e) {
        hideLoading();
        console.error("Error editing sale:", e);
        await showAlert("Failed to edit sale: " + e.message, "error");
    }
};

// ❌ DELETE SALE
window.deleteSale = async function(id, model, qty){
    const confirmed = await showConfirm(`Delete sale for ${getProductItemNo(model)} (${qty} pcs)? This will add ${qty} back to inventory.`, "Delete Sale");
    if (!confirmed) return;
    
    showLoading("Deleting sale and updating inventory...");
    
    try {
        await updateInventoryAddBack(model, qty);
        await deleteDoc(doc(db, "sales", id));
        
        hideLoading();
        await showToast(`✓ Sale deleted! ${qty} x ${getProductItemNo(model)} added back to inventory`, "success");
    } catch(e) {
        hideLoading();
        console.error("Error:", e);
        await showAlert("Failed to delete sale", "error");
    }
};

// 📊 LOAD SALES - SHOW ITEM NO INSTEAD OF SKU
function loadSales(){
    if(!currentUser) return;
    
    const q = query(collection(db, "sales"), where("userId", "==", currentUser.uid));
    onSnapshot(q, snapshot => {
        const tbody = document.getElementById("tbody");
        if(!tbody) return;

        let salesData = [];
        snapshot.forEach(docSnap => {
            let data = docSnap.data();
            data.id = docSnap.id;
            salesData.push(data);
        });

        salesData.sort((a, b) => new Date(a.date) - new Date(b.date));

        if(salesData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No sales yet</td>' + '</tr>';
            return;
        }

        tbody.innerHTML = "";
        let runningTotal = 0;

        salesData.forEach(s => {
            runningTotal += s.gross;
            const itemNo = getProductItemNo(s.model);
            const displayName = getProductDisplayName(s.model);
            
            tbody.innerHTML += `
            <tr>
                <td>${s.date}</td>
                <td>
                    <strong>${itemNo}</strong>
                    ${displayName !== itemNo ? `<br><span style="font-size: 11px; color: #888;">${displayName.substring(0, 40)}</span>` : ''}
                 </td>
                <td>${s.qty}</td>
                <td>₱${s.srp.toLocaleString()}</td>
                <td>₱${s.gross.toLocaleString()}</td>
                <td>₱${runningTotal.toLocaleString()}</td>
                <td>
                    <button onclick="editSale('${s.id}', '${s.model}', ${s.qty}, '${s.date}', ${s.gross})" style="background:#2196F3; margin-right:5px;">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button onclick="deleteSale('${s.id}', '${s.model}', ${s.qty})" style="background:#e74c3c;">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                 </td>
            </tr>
            `;
        });
    });
}

// 👤 LOAD USER INFO
async function loadUserInfo(){
    if(!currentUser) return;
    try {
        const q = query(collection(db, "users"), where("uid", "==", currentUser.uid));
        const snap = await getDocs(q);
        if(!snap.empty){
            let userData = snap.docs[0].data();
            const branchNameElement = document.getElementById("branchName");
            if(branchNameElement) {
                branchNameElement.innerText = userData.branch || "No Branch";
            }
        }
    } catch(e) {
        console.error("Error:", e);
    }
}

// Initialize dashboard
async function initializeDashboard() {
    setDefaultDate();
    setDefaultQuantity();
    await loadMasterProducts();
    await loadUserInventoryForDropdown();
    loadSales();
    loadUserInfo();
}

function setDefaultDate() {
    const dateInput = document.getElementById("date");
    if(dateInput) {
        const today = new Date().toISOString().split('T')[0];
        dateInput.value = today;
    }
}

function setDefaultQuantity() {
    const qtyInput = document.getElementById("qty");
    if(qtyInput) qtyInput.value = "1";
}

// 🔐 AUTH STATE
onAuthStateChanged(auth, async user => {
    if (sessionStorage.getItem("coordinatorLoggedIn") === "true") {
        console.log("Coordinator session active - skipping auth redirects");
        return;
    }
    
    if (!user && !window.location.pathname.includes("index.html") && 
        !window.location.pathname.includes("forgot.html") &&
        !window.location.pathname.includes("change-password.html") &&
        !window.location.pathname.includes("verify-email.html")) {
        window.location.href = "index.html";
        return;
    }

    if (user && !window.location.pathname.includes("change-password.html") &&
        !window.location.pathname.includes("verify-email.html")) {
        currentUser = user;
        
        const q = query(collection(db, "users"), where("uid", "==", user.uid));
        const snap = await getDocs(q);
        if (!snap.empty) {
            const userData = snap.docs[0].data();
            
            if (userData.role === "coordinator") {
                return;
            }
            
            if (userData.needsPasswordChange && !window.location.pathname.includes("change-password.html")) {
                window.location.href = "./.path/change-password.html";
                return;
            }
            if (!user.emailVerified && !window.location.pathname.includes("verify-email.html")) {
                window.location.href = "./.path/verify-email.html";
                return;
            }
        }
        
        if (window.location.pathname.includes("dashboard.html")) {
            setTimeout(() => initializeDashboard(), 100);
        }
    }
});

// 🔑 LOGIN
window.login = async () => {
    let userIdVal = document.getElementById("userId").value.trim();
    let pass = document.getElementById("password").value;

    if (!userIdVal || !pass) {
        await showAlert("Please enter User ID and password", "warning");
        return;
    }

    showLoading("Logging in...");

    try {
        if (userIdVal === "TM-Coor") {
            if (pass !== "TM-Coor") {
                hideLoading();
                await showAlert("Invalid coordinator credentials", "error");
                return;
            }
            
            const q = query(collection(db, "users"), where("userId", "==", "TM-Coor"));
            const snap = await getDocs(q);
            
            if (snap.empty) {
                await addDoc(collection(db, "users"), {
                    uid: "coordinator_fixed_" + Date.now(),
                    fname: "Admin",
                    lname: "Coordinator",
                    email: "coordinator@toughmama.com",
                    userId: "TM-Coor",
                    role: "coordinator",
                    createdAt: new Date()
                });
            }
            
            sessionStorage.setItem("coordinatorLoggedIn", "true");
            sessionStorage.setItem("userRole", "coordinator");
            hideLoading();
            await showToast("Welcome, Coordinator!", "success");
            window.location.href = "./coor/coordinator-dashboard.html";
            return;
        }
        
        const q = query(collection(db, "users"), where("userId", "==", userIdVal));
        const snap = await getDocs(q);

        if (snap.empty) {
            hideLoading();
            await showAlert("User ID not found. Please contact your coordinator.", "error");
            return;
        }

        let userData = snap.docs[0].data();
        let email = userData.email;

        try {
            var userCred = await signInWithEmailAndPassword(auth, email, pass);
        } catch (authError) {
            hideLoading();
            await showAlert("Invalid password. Please contact your coordinator for a password reset.", "error");
            return;
        }

        currentUser = userCred.user;

        if (userData.needsPasswordChange) {
            hideLoading();
            await showToast("Please change your password first", "info");
            window.location.href = "./.path/change-password.html";
            return;
        }
        
        if (!currentUser.emailVerified) {
            hideLoading();
            await showToast("Please verify your email first", "info");
            window.location.href = "./.path/verify-email.html";
            return;
        }
        
        hideLoading();
        await showToast("Login successful! Redirecting...", "success");
        window.location.href = "dashboard.html";

    } catch(e) {
        hideLoading();
        console.error("Login error:", e);
        await showAlert("Login failed: " + (e.message || "Invalid credentials"), "error");
    }
};

// 🚪 LOGOUT
window.logout = async () => {
    sessionStorage.removeItem("coordinatorLoggedIn");
    sessionStorage.removeItem("userRole");
    
    if (auth.currentUser && auth.currentUser.uid !== "coordinator_fixed") {
        await signOut(auth);
    }
    window.location.href = "index.html";
};

// 🔁 RESET PASSWORD
window.resetPassword = async function(){
    let emailVal = document.getElementById("resetEmail").value.trim();

    if(!emailVal) {
        await showAlert("Please enter your email address", "warning");
        return;
    }

    showLoading("Sending reset link...");

    try {
        await sendPasswordResetEmail(auth, emailVal);
        hideLoading();
        await showAlert("Password reset link has been sent to your email!", "success");
        window.location.href = "../index.html";
    } catch(e) {
        hideLoading();
        await showAlert("Failed to send reset link: " + e.message, "error");
    }
};

// 👁️ TOGGLE PASSWORD
window.togglePassword = function(inputId) {
    const input = document.getElementById(inputId);
    const icon = event.target;
    if (input.type === "password") {
        input.type = "text";
        icon.classList.remove("fa-eye");
        icon.classList.add("fa-eye-slash");
    } else {
        input.type = "password";
        icon.classList.remove("fa-eye-slash");
        icon.classList.add("fa-eye");
    }
};

// 🍔 MENU TOGGLE
window.toggleMenu = () => {
    const sidebar = document.getElementById("sidebar");
    if(sidebar) sidebar.classList.toggle("hidden");
};

// Close sidebar on outside click
document.addEventListener("click", function(e){
    const sidebar = document.getElementById("sidebar");
    const menuBtn = document.querySelector(".menuBtn");
    if(sidebar && !sidebar.classList.contains("hidden")){
        if(!sidebar.contains(e.target) && menuBtn && !menuBtn.contains(e.target)){
            sidebar.classList.add("hidden");
        }
    }
});

console.log("TOUGH MAMA - Script loaded with inventory-based product dropdown");