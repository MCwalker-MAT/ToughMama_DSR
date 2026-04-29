import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js";
import { getFirestore, collection, query, where, getDocs, addDoc, updateDoc, doc, onSnapshot, deleteDoc, getDoc } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";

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
let allOrders = [];

// Master products from JSON file
let masterProducts = [];
let branchSpecificPrices = new Map();

// Fixed supplier name
const FIXED_SUPPLIER = "CHERENZ GLOBAL MANUFACTURING INC.";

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
// LOAD MASTER PRODUCTS FROM JSON
// ========================================
async function loadMasterProducts() {
    try {
        const response = await fetch(`../.js/json/products.json?v=${Date.now()}`);
        if (!response.ok) throw new Error('Failed to load products.json');
        const data = await response.json();
        masterProducts = Array.isArray(data) ? data : (data.products || []);
        console.log(`Loaded ${masterProducts.length} master products for delivery`);
        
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

// Helper functions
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
// SEARCHABLE PRODUCT DROPDOWN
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
        const originalPrice = product.originalPrice || product.currentPrice || 0;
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
        
        optionDiv.addEventListener('click', (function(skuParam, itemNoParam, priceParam) {
            return function(e) {
                e.stopPropagation();
                selectProduct(skuParam, itemNoParam, priceParam);
            };
        })(product.sku, itemNo, effectivePrice));
        
        dropdown.appendChild(optionDiv);
    });
}

function selectProduct(sku, itemNo, price) {
    const searchInput = document.getElementById('productSearchInput');
    const dropdown = document.getElementById('productDropdown');
    const displayItemNo = itemNo || sku;
    
    searchInput.value = displayItemNo;
    document.getElementById('selectedProductSku').value = sku;
    document.getElementById('selectedProductPrice').value = price;
    
    dropdown.classList.remove('show');
    searchInput.blur();
    
    // Auto-focus on quantity field
    setTimeout(() => {
        const qtyField = document.getElementById('orderQuantity');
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
            document.getElementById('selectedProductSku').value = '';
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
    
    dropdown.addEventListener('click', (e) => {
        const option = e.target.closest('.custom-select-option');
        if (option) {
            justSelected = true;
        }
    });
}

function clearProductSelection() {
    const searchInput = document.getElementById('productSearchInput');
    const selectedSku = document.getElementById('selectedProductSku');
    const selectedPrice = document.getElementById('selectedProductPrice');
    
    if (searchInput) searchInput.value = '';
    if (selectedSku) selectedSku.value = '';
    if (selectedPrice) selectedPrice.value = '';
}

// ========================================
// LOAD USER INFO
// ========================================
onAuthStateChanged(auth, async (user) => {
    if (!user && !window.location.pathname.includes("index.html")) {
        window.location.href = "index.html";
        return;
    }
    
    if (user) {
        currentUser = user;
        await loadUserInfo();
        await loadMasterProducts();
        loadOrders();
        
        // Set default date to today
        const dateInput = document.getElementById("orderDate");
        if (dateInput) {
            const today = new Date().toISOString().split('T')[0];
            dateInput.value = today;
        }
    }
});

async function loadUserInfo() {
    try {
        const q = query(collection(db, "users"), where("uid", "==", currentUser.uid));
        const snap = await getDocs(q);
        
        if (!snap.empty) {
            const userData = snap.docs[0].data();
            currentBranch = userData.branch;
            document.getElementById("branchName").innerText = currentBranch || "No Branch";
        }
    } catch (e) {
        console.error("Error loading user info:", e);
    }
}

// ========================================
// LOAD ORDERS
// ========================================
function loadOrders() {
    const q = query(
        collection(db, "purchaseOrders"),
        where("userId", "==", currentUser.uid)
    );
    
    onSnapshot(q, (snapshot) => {
        allOrders = [];
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            data.id = docSnap.id;
            allOrders.push(data);
        });
        
        filterOrders();
        updateStats();
    });
}

window.filterOrders = function() {
    const statusFilter = document.getElementById("statusFilter").value;
    const dateFilter = document.getElementById("dateFilter").value;
    
    let filtered = [...allOrders];
    
    if (statusFilter !== "all") {
        filtered = filtered.filter(order => order.status === statusFilter);
    }
    
    if (dateFilter) {
        filtered = filtered.filter(order => order.orderDate === dateFilter);
    }
    
    displayOrders(filtered);
};

function displayOrders(orders) {
    const tbody = document.getElementById("ordersTbody");
    if (!tbody) return;
    
    if (orders.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">No purchase orders found</td>' + '</tr>';
        return;
    }
    
    tbody.innerHTML = "";
    
    orders.forEach(order => {
        const statusClass = `status-${order.status}`;
        const totalAmount = order.quantity * order.unitPrice;
        const itemNo = getProductItemNo(order.productModel);
        const productName = getProductDisplayName(order.productModel);
        
        tbody.innerHTML += `
            <tr>
                <td>${order.orderNumber || 'PO-' + order.id.slice(0, 8)}</td>
                <td>${order.orderDate}</td>
                <td>
                    <strong>${escapeHtml(itemNo)}</strong>
                    ${productName !== itemNo ? `<br><span style="font-size: 11px; color: #888;">${escapeHtml(productName.substring(0, 40))}</span>` : ''}
                 </td>
                <td>${order.quantity}</td>
                <td>₱${order.unitPrice.toLocaleString()}</td>
                <td>₱${totalAmount.toLocaleString()}</td>
                <td>${order.supplier || FIXED_SUPPLIER}</td>
                <td><span class="${statusClass}">${order.status.toUpperCase()}</span></td>
                <td>
                    ${order.status === 'pending' ? 
                        `<button class="receive-btn" onclick="receiveOrder('${order.id}')">
                            <i class="fas fa-check"></i> Receive
                        </button>
                        <button class="delete-btn" onclick="cancelOrder('${order.id}')">
                            <i class="fas fa-times"></i> Cancel
                        </button>` : 
                        order.status === 'received' ?
                        '<span style="color:#28a745;"><i class="fas fa-check-circle"></i> Completed</span>' :
                        '<span style="color:#dc3545;"><i class="fas fa-ban"></i> Cancelled</span>'
                    }
                 </td>
            </tr>
        `;
    });
}

// ========================================
// CREATE PURCHASE ORDER
// ========================================
window.createPurchaseOrder = async function() {
    const orderDate = document.getElementById("orderDate").value;
    const productSku = document.getElementById("selectedProductSku").value;
    const quantity = parseInt(document.getElementById("orderQuantity").value);
    const supplier = FIXED_SUPPLIER;
    
    if (!orderDate) {
        alert("Please select order date");
        return;
    }
    
    if (!productSku) {
        alert("Please select a product from the list");
        return;
    }
    
    if (isNaN(quantity) || quantity < 1) {
        alert("Please enter valid quantity");
        return;
    }
    
    const button = event.target;
    const originalText = button.innerHTML;
    button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';
    button.disabled = true;
    
    try {
        const unitPrice = getEffectivePrice(productSku);
        const orderNumber = `PO-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const itemNo = getProductItemNo(productSku);
        
        await addDoc(collection(db, "purchaseOrders"), {
            userId: currentUser.uid,
            orderNumber: orderNumber,
            orderDate: orderDate,
            productModel: productSku,
            quantity: quantity,
            unitPrice: unitPrice,
            supplier: supplier,
            status: "pending",
            createdAt: new Date()
        });
        
        alert(`Purchase Order created successfully!\nProduct: ${itemNo}\nQuantity: ${quantity}\nSupplier: ${supplier}`);
        
        // Clear form
        document.getElementById("orderQuantity").value = "";
        clearProductSelection();
        
    } catch (e) {
        console.error("Error creating P.O.:", e);
        alert("Failed to create purchase order: " + e.message);
    } finally {
        button.innerHTML = originalText;
        button.disabled = false;
    }
};

// ========================================
// RECEIVE ORDER
// ========================================
let currentReceiveId = null;

window.receiveOrder = function(id) {
    const order = allOrders.find(o => o.id === id);
    if (order) {
        currentReceiveId = id;
        const itemNo = getProductItemNo(order.productModel);
        document.getElementById("receiveProduct").textContent = `${itemNo} - ${getProductDisplayName(order.productModel).substring(0, 50)}`;
        document.getElementById("receiveQuantity").textContent = order.quantity;
        document.getElementById("receiveModal").style.display = "flex";
    }
};

window.confirmReceive = async function() {
    if (!currentReceiveId) return;
    
    try {
        const orderRef = doc(db, "purchaseOrders", currentReceiveId);
        const orderSnap = await getDoc(orderRef);
        const orderData = orderSnap.data();
        
        // Update order status
        await updateDoc(orderRef, {
            status: "received",
            receivedDate: new Date().toISOString().split('T')[0]
        });
        
        // Update inventory - ADD to existing stock
        const inventoryQuery = query(
            collection(db, "inventory"),
            where("userId", "==", currentUser.uid),
            where("productModel", "==", orderData.productModel)
        );
        
        const inventorySnap = await getDocs(inventoryQuery);
        const effectivePrice = getEffectivePrice(orderData.productModel);
        const itemNo = getProductItemNo(orderData.productModel);
        
        if (inventorySnap.empty) {
            // Create new inventory entry
            await addDoc(collection(db, "inventory"), {
                userId: currentUser.uid,
                productModel: orderData.productModel,
                quantity: orderData.quantity,
                reorderPoint: 5,
                lastUpdated: new Date(),
                price: effectivePrice
            });
        } else {
            // Update existing inventory - ADD to current stock
            const inventoryDoc = inventorySnap.docs[0];
            const currentStock = inventoryDoc.data().quantity || 0;
            await updateDoc(doc(db, "inventory", inventoryDoc.id), {
                quantity: currentStock + orderData.quantity,
                lastUpdated: new Date()
            });
        }
        
        alert(`Order received!\n${orderData.quantity} x ${itemNo} added to inventory.`);
        closeReceiveModal();
        
    } catch (e) {
        console.error("Error receiving order:", e);
        alert("Failed to receive order: " + e.message);
    }
};

window.cancelOrder = async function(id) {
    if (!confirm("Are you sure you want to cancel this order?")) return;
    
    try {
        await updateDoc(doc(db, "purchaseOrders", id), {
            status: "cancelled"
        });
        alert("Order cancelled successfully!");
    } catch (e) {
        console.error("Error cancelling order:", e);
        alert("Failed to cancel order");
    }
};

window.closeReceiveModal = function() {
    document.getElementById("receiveModal").style.display = "none";
    currentReceiveId = null;
};

// ========================================
// UPDATE STATS
// ========================================
async function updateStats() {
    try {
        const q = query(collection(db, "purchaseOrders"), where("userId", "==", currentUser?.uid));
        const snapshot = await getDocs(q);
        
        const totalOrders = snapshot.size;
        let pendingOrders = 0;
        let totalAmount = 0;
        
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.status === "pending") {
                pendingOrders++;
            }
            if (data.status !== "cancelled") {
                totalAmount += data.quantity * data.unitPrice;
            }
        });
        
        document.getElementById("totalOrders").textContent = totalOrders;
        document.getElementById("pendingOrders").textContent = pendingOrders;
        document.getElementById("totalAmount").textContent = `₱${totalAmount.toLocaleString()}`;
    } catch (e) {
        console.error("Error updating stats:", e);
    }
}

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

document.addEventListener("click", function(e) {
    const sidebar = document.getElementById("sidebar");
    const menuBtn = document.querySelector(".menuBtn");
    
    if (sidebar && !sidebar.classList.contains("hidden")) {
        if (!sidebar.contains(e.target) && menuBtn && !menuBtn.contains(e.target)) {
            sidebar.classList.add("hidden");
        }
    }
});

console.log("Delivery.js loaded - Products from coordinator's JSON, Fixed supplier: CHERENZ GLOBAL MANUFACTURING INC.");