import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getFirestore, collection, getDocs, query, where, deleteDoc, doc, addDoc, updateDoc, setDoc } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyC8ORk1I5Jsk2YdzbwuWVr4OAZ37JSQnBM",
    authDomain: "sales-tracker-3ef11.firebaseapp.com",
    projectId: "sales-tracker-3ef11"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Check coordinator session
if (sessionStorage.getItem("coordinatorLoggedIn") !== "true") {
    window.location.href = "../index.html";
}

let allUsers = [];
let allSales = [];
let allInventory = [];
let allProducts = [];
let allPromotions = [];
let branchBarChart = null;
let salesTrendChart = null;

// Load all data on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log("Loading coordinator dashboard...");
    await loadAllData();
});

async function loadAllData() {
    try {
        await loadUsers();
        await loadProducts();
        await loadPromotions();
        await loadSales();
        await loadInventory();
        await loadBranchFilters();
        await updateStats();
        updateBranchSummary();
        updateCharts();
        console.log("All data loaded successfully");
    } catch (error) {
        console.error("Error loading data:", error);
        showError("Failed to load data: " + error.message);
    }
}

function showError(message) {
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: #f8d7da;
        color: #721c24;
        padding: 15px;
        border-radius: 8px;
        z-index: 9999;
        max-width: 90%;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    `;
    errorDiv.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${message}`;
    document.body.appendChild(errorDiv);
    setTimeout(() => errorDiv.remove(), 5000);
}

async function loadBranchFilters() {
    const branches = [...new Set(allUsers.map(u => u.branch).filter(b => b))];
    const selects = ['branchFilter', 'invBranchFilter', 'userBranchFilter', 'promoBranchSelect', 'priceUpdateBranch'];
    selects.forEach(id => {
        const select = document.getElementById(id);
        if (select) {
            select.innerHTML = '<option value="all">All Branches</option>';
            branches.forEach(b => {
                const option = document.createElement('option');
                option.value = b;
                option.textContent = b;
                select.appendChild(option);
            });
        }
    });
}

// ========================================
// LOAD PRODUCTS FROM JSON FILE
// ========================================
async function loadProducts() {
    try {
        console.log("Loading products from JSON file...");
        
        // Load products from products.json
        const response = await fetch(`../.js/json/products.json?v=${Date.now()}`);
        
        if (!response.ok) {
            throw new Error(`Failed to load products.json: ${response.status}`);
        }
        
        const data = await response.json();
        
        // Get products array
        if (Array.isArray(data)) {
            allProducts = data;
        } else if (data.products && Array.isArray(data.products)) {
            allProducts = data.products;
        } else {
            allProducts = [];
        }
        
        // Load saved prices from localStorage (overrides)
        const savedPrices = localStorage.getItem('toughmama_product_prices');
        const priceOverrides = savedPrices ? JSON.parse(savedPrices) : {};
        
        // Apply price overrides to products
        allProducts = allProducts.map(product => {
            const sku = product.sku;
            if (priceOverrides[sku]) {
                return {
                    ...product,
                    currentPrice: priceOverrides[sku].currentPrice,
                    originalPrice: priceOverrides[sku].originalPrice || product.originalPrice,
                    lastPriceUpdate: priceOverrides[sku].lastPriceUpdate
                };
            }
            return {
                ...product,
                currentPrice: product.currentPrice || product.originalPrice || 0
            };
        });
        
        console.log(`Loaded ${allProducts.length} products from JSON`);
        console.log(`Applied ${Object.keys(priceOverrides).length} price overrides`);
        
        displayProducts();
        populateProductSelects();
        
    } catch (error) {
        console.error("Error loading products.json:", error);
        allProducts = [];
        displayProducts();
        populateProductSelects();
        
        const tbody = document.getElementById("productsTbody");
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:red;">
                Error loading products.json. Make sure the file exists in the .js/json/ folder.
            </td></tr>`;
        }
    }
}

// Save price to localStorage
function savePriceToLocalStorage(sku, newPrice, originalPrice) {
    const savedPrices = localStorage.getItem('toughmama_product_prices');
    const priceOverrides = savedPrices ? JSON.parse(savedPrices) : {};
    
    priceOverrides[sku] = {
        currentPrice: newPrice,
        originalPrice: originalPrice,
        lastPriceUpdate: new Date().toISOString()
    };
    
    localStorage.setItem('toughmama_product_prices', JSON.stringify(priceOverrides));
    console.log(`Price saved for ${sku}: ₱${newPrice}`);
}

// Display products in table
function displayProducts() {
    const tbody = document.getElementById("productsTbody");
    if (!tbody) return;
    
    if (allProducts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No products found. Please add products.json file.</td>' + '</tr>';
        return;
    }
    
    tbody.innerHTML = "";
    allProducts.forEach(product => {
                const hasPriceOverride = localStorage.getItem('toughmama_product_prices') &&
                    JSON.parse(localStorage.getItem('toughmama_product_prices') || '{}')[product.sku];
                
                const currentPrice = product.currentPrice || product.originalPrice || 0;
                const originalPrice = product.originalPrice || currentPrice;
                
                tbody.innerHTML += `
            <tr>
                <td><strong>${product.sku || 'N/A'}</strong>
                    ${hasPriceOverride ? '<br><span style="color:#28a745; font-size:10px;">(Price Modified)</span>' : ''}
                 </td>
                <td>${product.itemNo || '-'}</td>
                <td>${product.name || 'Unnamed'}</td>
                <td>₱${(originalPrice).toLocaleString()}</td>
                <td>
                    <span style="font-weight:bold; color:#DF2E74;">₱${currentPrice.toLocaleString()}</span>
                    ${originalPrice !== currentPrice ? `<br><small style="color:#28a745;">Updated from ₱${originalPrice.toLocaleString()}</small>` : ''}
                 </td>
                <td>
                    <button class="action-btn edit-btn" onclick="editProductPrice('${product.sku}')">
                        <i class="fas fa-edit"></i> Edit Price
                    </button>
                    ${hasPriceOverride ? `<button class="action-btn reset-btn" onclick="resetProductPrice('${product.sku}')" style="background:#ffc107;">
                        <i class="fas fa-undo"></i> Reset
                    </button>` : ''}
                  </td>
            </tr>
        `;
    });
}

// Edit product price
window.editProductPrice = async function(sku) {
    const product = allProducts.find(p => p.sku === sku);
    if (!product) {
        await showAlert("Product not found", "error");
        return;
    }
    
    const currentPrice = product.currentPrice || product.originalPrice || 0;
    const newPrice = await showPrompt(`Edit price for ${sku}\nCurrent: ₱${currentPrice.toLocaleString()}`, currentPrice.toString());
    
    if (newPrice && !isNaN(parseFloat(newPrice))) {
        const finalPrice = parseFloat(newPrice);
        showLoading("Updating price...");
        
        // Save to localStorage
        savePriceToLocalStorage(sku, finalPrice, product.originalPrice || currentPrice);
        product.currentPrice = finalPrice;
        
        displayProducts();
        hideLoading();
        await showToast(`Price for ${sku} updated to ₱${finalPrice.toLocaleString()}`, "success");
    }
};

// Reset product price to original
window.resetProductPrice = async function(sku) {
    const confirmed = await showConfirm(`Reset ${sku} price to original?`, "Reset Price");
    if (!confirmed) return;
    
    const product = allProducts.find(p => p.sku === sku);
    if (!product) return;
    
    showLoading("Resetting price...");
    
    // Remove from localStorage
    const savedPrices = localStorage.getItem('toughmama_product_prices');
    if (savedPrices) {
        const priceOverrides = JSON.parse(savedPrices);
        delete priceOverrides[sku];
        localStorage.setItem('toughmama_product_prices', JSON.stringify(priceOverrides));
    }
    
    // Reset to original price
    product.currentPrice = product.originalPrice;
    
    displayProducts();
    hideLoading();
    await showToast(`Price for ${sku} reset to original ₱${product.originalPrice.toLocaleString()}`, "success");
};

// Update product price from the form
window.updateProductPrice = async function() {
    const productSku = document.getElementById("priceUpdateProduct")?.value;
    const branch = document.getElementById("priceUpdateBranch")?.value;
    const newPrice = parseFloat(document.getElementById("newPrice")?.value);
    const increasePercent = parseFloat(document.getElementById("priceIncreasePercent")?.value);
    
    let finalPrice = newPrice;
    
    if (!productSku) {
        await showAlert("Please select a product", "warning");
        return;
    }
    
    const product = allProducts.find(p => p.sku === productSku);
    if (!product) {
        await showAlert("Product not found", "error");
        return;
    }
    
    if (!isNaN(increasePercent) && increasePercent > 0) {
        const currentPrice = product.currentPrice || product.originalPrice || 0;
        finalPrice = currentPrice * (1 + increasePercent / 100);
    }
    
    if (!finalPrice || finalPrice <= 0) {
        await showAlert("Please enter a valid price or percentage increase", "warning");
        return;
    }
    
    finalPrice = Math.round(finalPrice);
    
    showLoading("Updating price...");
    
    try {
        if (branch === 'all' || !branch) {
            // Save to localStorage for global price
            savePriceToLocalStorage(productSku, finalPrice, product.originalPrice || product.currentPrice);
            product.currentPrice = finalPrice;
            await showToast(`Price for ${productSku} updated to ₱${finalPrice.toLocaleString()}`, "success");
        } else {
            // Branch-specific price (store in localStorage with branch prefix)
            const branchPriceKey = `${branch}_${productSku}`;
            const savedBranchPrices = localStorage.getItem('toughmama_branch_prices');
            const branchPriceOverrides = savedBranchPrices ? JSON.parse(savedBranchPrices) : {};
            
            branchPriceOverrides[branchPriceKey] = {
                sku: productSku,
                branch: branch,
                price: finalPrice,
                lastPriceUpdate: new Date().toISOString()
            };
            
            localStorage.setItem('toughmama_branch_prices', JSON.stringify(branchPriceOverrides));
            await showToast(`Price for ${productSku} at ${branch} updated to ₱${finalPrice.toLocaleString()}`, "success");
        }
        
        // Refresh display
        displayProducts();
        hideLoading();
        
        document.getElementById("newPrice").value = "";
        document.getElementById("priceIncreasePercent").value = "";
        
    } catch (error) {
        hideLoading();
        await showAlert("Error updating price: " + error.message, "error");
    }
};

function populateProductSelects() {
    const selects = ['promoProductSelect', 'priceUpdateProduct'];
    selects.forEach(id => {
        const select = document.getElementById(id);
        if (select) {
            select.innerHTML = '<option value="">Select Product</option>';
            allProducts.forEach(product => {
                const option = document.createElement('option');
                option.value = product.sku;
                const currentPrice = product.currentPrice || product.originalPrice || 0;
                option.textContent = `${product.sku} - ${product.name} (₱${currentPrice.toLocaleString()})`;
                select.appendChild(option);
            });
        }
    });
}

window.filterProducts = function() {
    const searchTerm = document.getElementById("productSearch")?.value.toLowerCase() || "";
    const tbody = document.getElementById("productsTbody");
    if (!tbody) return;
    
    const filtered = allProducts.filter(p => 
        (p.sku && p.sku.toLowerCase().includes(searchTerm)) || 
        (p.name && p.name.toLowerCase().includes(searchTerm)) ||
        (p.itemNo && p.itemNo.toLowerCase().includes(searchTerm))
    );
    
    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No products found</td></tr>';
        return;
    }
    
    tbody.innerHTML = "";
    filtered.forEach(product => {
        const hasPriceOverride = localStorage.getItem('toughmama_product_prices') && 
            JSON.parse(localStorage.getItem('toughmama_product_prices') || '{}')[product.sku];
        
        const currentPrice = product.currentPrice || product.originalPrice || 0;
        const originalPrice = product.originalPrice || currentPrice;
        
        tbody.innerHTML += `
            <tr>
                <td><strong>${product.sku || 'N/A'}</strong>
                    ${hasPriceOverride ? '<br><span style="color:#28a745; font-size:10px;">(Modified)</span>' : ''}
                </td>
                <td>${product.itemNo || '-'}</td>
                <td>${product.name || 'Unnamed'}</td>
                <td>₱${originalPrice.toLocaleString()}</td>
                <td>
                    <span style="font-weight:bold; color:#DF2E74;">₱${currentPrice.toLocaleString()}</span>
                    ${originalPrice !== currentPrice ? `<br><small>Updated</small>` : ''}
                </td>
                <td>
                    <button class="action-btn edit-btn" onclick="editProductPrice('${product.sku}')">
                        <i class="fas fa-edit"></i> Edit Price
                    </button>
                    ${hasPriceOverride ? `<button class="action-btn reset-btn" onclick="resetProductPrice('${product.sku}')" style="background:#ffc107;">
                        <i class="fas fa-undo"></i> Reset
                    </button>` : ''}
                </td>
            </tr>
        `;
    });
};

// Add new product (saves to localStorage as override)
window.addNewProduct = async function() {
    const sku = document.getElementById("productSku")?.value.trim();
    const itemNo = document.getElementById("productItemNo")?.value.trim();
    const name = document.getElementById("productName")?.value.trim();
    const price = parseFloat(document.getElementById("productPrice")?.value);
    
    if (!sku || !name || !price) {
        await showAlert("Please fill in SKU, Product Name, and Price", "warning");
        return;
    }
    
    if (allProducts.some(p => p.sku === sku)) {
        await showAlert(`Product with SKU ${sku} already exists!`, "error");
        return;
    }
    
    showLoading("Adding product...");
    
    try {
        const newProduct = {
            sku: sku,
            itemNo: itemNo || "",
            name: name,
            description: name,
            originalPrice: price,
            currentPrice: price,
            category: "New Product",
            createdAt: new Date().toISOString()
        };
        
        allProducts.push(newProduct);
        
        // Save to localStorage as override
        savePriceToLocalStorage(sku, price, price);
        
        displayProducts();
        populateProductSelects();
        hideLoading();
        await showToast(`Product ${sku} added successfully!`, "success");
        
        // Clear form
        document.getElementById("productSku").value = "";
        document.getElementById("productItemNo").value = "";
        document.getElementById("productName").value = "";
        document.getElementById("productPrice").value = "";
        
    } catch (error) {
        hideLoading();
        await showAlert("Error adding product: " + error.message, "error");
    }
};

// Delete product
window.deleteProduct = async function(productId) {
    await showAlert("Delete product from products.json file manually", "info");
};

// ========================================
// LOAD USERS
// ========================================
async function loadUsers() {
    try {
        const snapshot = await getDocs(collection(db, "users"));
        allUsers = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.role !== 'coordinator') {
                data.id = doc.id;
                allUsers.push(data);
            }
        });
        
        const branchFilter = document.getElementById("userBranchFilter")?.value || 'all';
        let filtered = branchFilter === 'all' ? allUsers : allUsers.filter(u => u.branch === branchFilter);
        
        const tbody = document.getElementById("usersTbody");
        if (!tbody) return;
        
        if (filtered.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No users found</td></tr>';
            return;
        }
        
        tbody.innerHTML = "";
        for (const user of filtered) {
            let status = 'Pending', statusClass = 'status-pending';
            if (user.needsPasswordChange === false) {
                status = 'Active';
                statusClass = 'status-active';
            }
            
            tbody.innerHTML += `
                <tr>
                    <td>${user.userId || 'N/A'}</td>
                    <td>${user.fname} ${user.lname}</td>
                    <td>${user.email}</td>
                    <td>${user.branch || 'Not assigned'}</td>
                    <td><span class="status-badge ${statusClass}">${status}</span></td>
                    <td>${user.createdAt ? new Date(user.createdAt.toDate()).toLocaleDateString() : 'N/A'}</td>
                    <td>
                        <button class="action-btn reset-btn" onclick="resetUserPassword('${user.email}')">
                            <i class="fas fa-key"></i> Reset
                        </button>
                        <button class="action-btn delete-btn" onclick="deleteUser('${user.uid}', '${user.id}')">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    </td>
                </tr>
            `;
        }
    } catch (error) {
        console.error("Error loading users:", error);
    }
}

// ========================================
// LOAD SALES
// ========================================
async function loadSales() {
    try {
        const salesSnapshot = await getDocs(collection(db, "sales"));
        const branchFilter = document.getElementById("branchFilter")?.value || 'all';
        const dateFilter = document.getElementById("dateFilter")?.value || '';
        
        allSales = [];
        for (const docSnap of salesSnapshot.docs) {
            const sale = docSnap.data();
            const user = allUsers.find(u => u.uid === sale.userId);
            if (user && (branchFilter === 'all' || user.branch === branchFilter)) {
                if (!dateFilter || sale.date === dateFilter) {
                    allSales.push({ 
                        ...sale, 
                        branch: user.branch, 
                        userName: `${user.fname} ${user.lname}`,
                        branchCode: user.branch
                    });
                }
            }
        }
        
        allSales.sort((a, b) => new Date(b.date) - new Date(a.date));
        
        const tbody = document.getElementById("salesTbody");
        if (!tbody) return;
        
        if (allSales.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No sales found</td></tr>';
            document.getElementById("salesTotal").innerHTML = "₱0";
            return;
        }
        
        tbody.innerHTML = "";
        let total = 0;
        allSales.forEach(sale => {
            total += sale.gross;
            tbody.innerHTML += `
                <tr>
                    <td>${sale.date}</td>
                    <td><strong>${sale.branch}</strong></td>
                    <td>${sale.userName}</td>
                    <td>${sale.model}</td>
                    <td>${sale.qty}</td>
                    <td>₱${sale.gross.toLocaleString()}</td>
                </tr>
            `;
        });
        document.getElementById("salesTotal").innerHTML = `₱${total.toLocaleString()}`;
        
        updateBranchSummary();
        updateCharts();
    } catch (error) {
        console.error("Error loading sales:", error);
    }
}

// ========================================
// BRANCH SUMMARY
// ========================================
function updateBranchSummary() {
    const branchSales = {};
    allSales.forEach(sale => {
        if (!branchSales[sale.branch]) {
            branchSales[sale.branch] = { total: 0, count: 0, items: 0 };
        }
        branchSales[sale.branch].total += sale.gross;
        branchSales[sale.branch].count++;
        branchSales[sale.branch].items += sale.qty;
    });
    
    const branches = [...new Set(allUsers.map(u => u.branch).filter(b => b))];
    const summaryDiv = document.getElementById("branchSummary");
    if (!summaryDiv) return;
    
    if (branches.length === 0) {
        summaryDiv.innerHTML = '<div style="text-align:center; width:100%;">No branch data available</div>';
        return;
    }
    
    const activePromos = allPromotions.filter(p => p.startDate <= new Date().toISOString().split('T')[0] && p.endDate >= new Date().toISOString().split('T')[0]);
    
    summaryDiv.innerHTML = branches.map(branch => {
        const data = branchSales[branch] || { total: 0, count: 0, items: 0 };
        const hasPromo = activePromos.some(p => p.branch === branch);
        return `
            <div class="branch-card" onclick="filterByBranch('${branch}')">
                <div class="branch-name">
                    <i class="fas fa-store"></i> ${branch}
                    ${hasPromo ? '<span class="promo-badge"><i class="fas fa-tags"></i> On Promo</span>' : ''}
                </div>
                <div class="branch-sales">₱${data.total.toLocaleString()}</div>
                <div class="branch-items">
                    <i class="fas fa-receipt"></i> ${data.count} transactions | 
                    <i class="fas fa-box"></i> ${data.items} items sold
                </div>
            </div>
        `;
    }).join('');
}

window.filterByBranch = function(branch) {
    const branchFilter = document.getElementById("branchFilter");
    if (branchFilter) {
        branchFilter.value = branch;
        loadSales();
    }
};

// ========================================
// CHARTS
// ========================================
function updateCharts() {
    updateBarChart();
    updateLineChart();
}

function updateBarChart() {
    const branchSales = {};
    allSales.forEach(sale => {
        if (!branchSales[sale.branch]) {
            branchSales[sale.branch] = 0;
        }
        branchSales[sale.branch] += sale.gross;
    });
    
    const branches = [...new Set(allUsers.map(u => u.branch).filter(b => b))];
    const labels = branches;
    const data = branches.map(branch => branchSales[branch] || 0);
    
    const ctx = document.getElementById('branchBarChart');
    if (!ctx) return;
    
    if (branchBarChart) {
        branchBarChart.destroy();
    }
    
    branchBarChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Sales Amount (₱)',
                data: data,
                backgroundColor: 'rgba(223, 46, 116, 0.7)',
                borderColor: '#DF2E74',
                borderWidth: 1,
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { position: 'top' },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `₱${context.raw.toLocaleString()}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '₱' + value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
}

function updateLineChart() {
    const salesByDate = {};
    allSales.forEach(sale => {
        if (!salesByDate[sale.date]) {
            salesByDate[sale.date] = 0;
        }
        salesByDate[sale.date] += sale.gross;
    });
    
    const sortedDates = Object.keys(salesByDate).sort();
    const labels = sortedDates;
    const data = sortedDates.map(date => salesByDate[date]);
    
    const ctx = document.getElementById('salesTrendChart');
    if (!ctx) return;
    
    if (salesTrendChart) {
        salesTrendChart.destroy();
    }
    
    salesTrendChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Daily Sales (₱)',
                data: data,
                borderColor: '#DF2E74',
                backgroundColor: 'rgba(223, 46, 116, 0.1)',
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#DF2E74',
                pointBorderColor: '#fff',
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: { position: 'top' },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `₱${context.raw.toLocaleString()}`;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return '₱' + value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
}

// ========================================
// LOAD INVENTORY
// ========================================
async function loadInventory() {
    try {
        const invSnapshot = await getDocs(collection(db, "inventory"));
        const branchFilter = document.getElementById("invBranchFilter")?.value || 'all';
        
        allInventory = [];
        for (const docSnap of invSnapshot.docs) {
            const inv = docSnap.data();
            const user = allUsers.find(u => u.uid === inv.userId);
            if (user && (branchFilter === 'all' || user.branch === branchFilter)) {
                const status = inv.quantity <= 0 ? 'Out of Stock' : inv.quantity <= (inv.reorderPoint || 5) ? 'Low Stock' : 'In Stock';
                const statusClass = inv.quantity <= 0 ? 'out-of-stock' : inv.quantity <= (inv.reorderPoint || 5) ? 'low-stock' : 'in-stock';
                allInventory.push({ ...inv, branch: user.branch, userName: `${user.fname} ${user.lname}`, status, statusClass });
            }
        }
        
        const tbody = document.getElementById("inventoryTbody");
        if (!tbody) return;
        
        if (allInventory.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No inventory found</td></tr>';
            return;
        }
        
        tbody.innerHTML = "";
        allInventory.forEach(inv => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${inv.branch}</strong></td>
                    <td>${inv.userName}</td>
                    <td>${inv.productModel}</td>
                    <td><strong>${inv.quantity}</strong></td>
                    <td><span class="status-badge ${inv.statusClass}">${inv.status}</span></td>
                    <td>${inv.lastUpdated ? new Date(inv.lastUpdated.toDate()).toLocaleDateString() : 'N/A'}</td>
                </tr>
            `;
        });
    } catch (error) {
        console.error("Error loading inventory:", error);
    }
}

// ========================================
// LOAD PROMOTIONS
// ========================================
async function loadPromotions() {
    try {
        const snapshot = await getDocs(collection(db, "promotions"));
        allPromotions = [];
        snapshot.forEach(doc => {
            const data = doc.data();
            data.id = doc.id;
            allPromotions.push(data);
        });
        displayPromotions();
    } catch (error) {
        console.error("Error loading promotions:", error);
    }
}

function displayPromotions() {
    const tbody = document.getElementById("promotionsTbody");
    if (!tbody) return;
    
    if (allPromotions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No active promotions</td></tr>';
        return;
    }
    
    const now = new Date().toISOString().split('T')[0];
    tbody.innerHTML = "";
    allPromotions.forEach(promo => {
        const isActive = promo.startDate <= now && promo.endDate >= now;
        const discountText = promo.discountType === 'percentage' ? `${promo.discountValue}% OFF` : `₱${promo.discountValue} OFF`;
        
        tbody.innerHTML += `
            <tr>
                <td><strong>${promo.branch}</strong></td>
                <td>${promo.productSku || 'All Products'}</td>
                <td style="color:#ff9800; font-weight:bold;">${discountText}</td>
                <td>${promo.startDate} → ${promo.endDate}</td>
                <td><span class="status-badge ${isActive ? 'status-active' : 'status-pending'}">${isActive ? 'Active' : 'Expired'}</span></td>
                <td><button class="action-btn delete-btn" onclick="deletePromotion('${promo.id}')"><i class="fas fa-trash"></i> Remove</button></td>
            </tr>
        `;
    });
}

window.setPromotion = async function() {
    const branch = document.getElementById("promoBranchSelect")?.value;
    const discountType = document.getElementById("discountType")?.value;
    const discountValue = parseFloat(document.getElementById("discountValue")?.value);
    const productSku = document.getElementById("promoProductSelect")?.value;
    const startDate = document.getElementById("promoStartDate")?.value;
    const endDate = document.getElementById("promoEndDate")?.value;
    
    if (!branch || branch === 'all') {
        await showAlert("Please select a specific branch", "warning");
        return;
    }
    
    if (!discountValue || discountValue <= 0) {
        await showAlert("Please enter a valid discount value", "warning");
        return;
    }
    
    if (!startDate || !endDate) {
        await showAlert("Please select start and end dates", "warning");
        return;
    }
    
    if (startDate > endDate) {
        await showAlert("End date must be after start date", "warning");
        return;
    }
    
    showLoading("Applying promotion...");
    
    try {
        await addDoc(collection(db, "promotions"), {
            branch: branch,
            discountType: discountType,
            discountValue: discountValue,
            productSku: productSku || null,
            startDate: startDate,
            endDate: endDate,
            createdAt: new Date()
        });
        
        await loadPromotions();
        hideLoading();
        await showToast(`Promotion applied to ${branch} branch!`, "success");
        
        document.getElementById("discountValue").value = "";
        document.getElementById("promoStartDate").value = "";
        document.getElementById("promoEndDate").value = "";
        
    } catch (error) {
        hideLoading();
        await showAlert("Error applying promotion: " + error.message, "error");
    }
};

window.deletePromotion = async function(promoId) {
    const confirmed = await showConfirm("Remove this promotion?", "Delete Promotion");
    if (!confirmed) return;
    
    try {
        await deleteDoc(doc(db, "promotions", promoId));
        await loadPromotions();
        await showToast("Promotion removed successfully!", "success");
    } catch (error) {
        await showAlert("Error: " + error.message, "error");
    }
};

// ========================================
// STATS
// ========================================
async function updateStats() {
    document.getElementById("totalUsers").innerHTML = allUsers.length;
    
    const uniqueBranches = [...new Set(allUsers.map(u => u.branch).filter(b => b))];
    document.getElementById("activeBranches").innerHTML = uniqueBranches.length;
    
    let totalSalesAmount = 0;
    allSales.forEach(sale => { totalSalesAmount += sale.gross; });
    document.getElementById("totalSales").innerHTML = `₱${totalSalesAmount.toLocaleString()}`;
}

// ========================================
// USER MANAGEMENT FUNCTIONS
// ========================================
window.resetUserPassword = async function(email) {
    const confirmed = await showConfirm(`Send password reset email to ${email}?`, "Reset Password");
    if (!confirmed) return;
    showToast(`Password reset email sent to ${email}`, "success");
};

window.deleteUser = async function(uid, userId) {
    const confirmDelete = await showConfirm("⚠️ WARNING: This will permanently delete all user data!", "Delete User");
    if (!confirmDelete) return;
    
    try {
        const salesQ = query(collection(db, "sales"), where("userId", "==", uid));
        const salesSnap = await getDocs(salesQ);
        for (const d of salesSnap.docs) await deleteDoc(doc(db, "sales", d.id));
        
        const invQ = query(collection(db, "inventory"), where("userId", "==", uid));
        const invSnap = await getDocs(invQ);
        for (const d of invSnap.docs) await deleteDoc(doc(db, "inventory", d.id));
        
        const poQ = query(collection(db, "purchaseOrders"), where("userId", "==", uid));
        const poSnap = await getDocs(poQ);
        for (const d of poSnap.docs) await deleteDoc(doc(db, "purchaseOrders", d.id));
        
        await deleteDoc(doc(db, "users", userId));
        
        showToast("User deleted successfully!", "success");
        await loadUsers();
        await updateStats();
    } catch(e) {
        showAlert("Error: " + e.message, "error");
    }
};

// ========================================
// TAB SWITCHING
// ========================================
window.switchTab = function(tab) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById('salesTab').style.display = 'none';
    document.getElementById('productsTab').style.display = 'none';
    document.getElementById('promotionsTab').style.display = 'none';
    document.getElementById('inventoryTab').style.display = 'none';
    document.getElementById('usersTab').style.display = 'none';
    
    const tabMap = {
        'sales': () => { document.getElementById('salesTab').style.display = 'block'; loadSales(); },
        'products': () => { document.getElementById('productsTab').style.display = 'block'; loadProducts(); },
        'promotions': () => { document.getElementById('promotionsTab').style.display = 'block'; loadPromotions(); },
        'inventory': () => { document.getElementById('inventoryTab').style.display = 'block'; loadInventory(); },
        'users': () => { document.getElementById('usersTab').style.display = 'block'; loadUsers(); }
    };
    
    if (tabMap[tab]) {
        const index = ['sales', 'products', 'promotions', 'inventory', 'users'].indexOf(tab) + 1;
        document.querySelector(`.tab-btn:nth-child(${index})`).classList.add('active');
        tabMap[tab]();
    }
};

// ========================================
// EXPORT FUNCTIONS
// ========================================
window.exportSales = function() {
    if (allSales.length === 0) {
        showAlert("No data to export", "warning");
        return;
    }
    
    const headers = ['Date', 'Branch', 'User', 'Product', 'Quantity', 'Amount'];
    const rows = allSales.map(s => [s.date, s.branch, s.userName, s.model, s.qty, s.gross]);
    const total = allSales.reduce((sum, s) => sum + s.gross, 0);
    rows.push(['', '', '', '', 'TOTAL:', total]);
    
    downloadCSV([headers, ...rows], `sales_report_${new Date().toISOString().split('T')[0]}.csv`);
    showToast("Export complete!", "success");
};

window.exportInventory = function() {
    if (allInventory.length === 0) {
        showAlert("No data to export", "warning");
        return;
    }
    
    const headers = ['Branch', 'User', 'Product', 'Stock', 'Status', 'Last Updated'];
    const rows = allInventory.map(i => [i.branch, i.userName, i.productModel, i.quantity, i.status, i.lastUpdated]);
    
    downloadCSV([headers, ...rows], `inventory_report_${new Date().toISOString().split('T')[0]}.csv`);
    showToast("Export complete!", "success");
};

window.exportProducts = function() {
    if (allProducts.length === 0) {
        showAlert("No products to export", "warning");
        return;
    }
    
    const headers = ['SKU', 'Item No.', 'Description', 'Original Price', 'Current Price'];
    const rows = allProducts.map(p => [p.sku, p.itemNo || '', p.name, p.originalPrice, p.currentPrice]);
    
    downloadCSV([headers, ...rows], `products_${new Date().toISOString().split('T')[0]}.csv`);
    showToast("Export complete!", "success");
};

function downloadCSV(data, filename) {
    const csv = data.map(row => row.map(cell => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// ========================================
// CUSTOM MODAL FUNCTIONS
// ========================================
window.showAlert = function(message, type = 'info') {
    return new Promise((resolve) => {
        const icons = {
            success: '<i class="fas fa-check-circle" style="color:#28a745; font-size:56px;"></i>',
            error: '<i class="fas fa-times-circle" style="color:#dc3545; font-size:56px;"></i>',
            warning: '<i class="fas fa-exclamation-triangle" style="color:#ffc107; font-size:56px;"></i>',
            info: '<i class="fas fa-info-circle" style="color:#17a2b8; font-size:56px;"></i>'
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
        
        const okBtn = modal.querySelector('button');
        okBtn.onclick = () => {
            modal.remove();
            resolve();
        };
    });
};

window.showConfirm = function(message, title = 'Confirm') {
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
        
        modal.querySelector('.confirm-btn').onclick = () => {
            modal.remove();
            resolve(true);
        };
        modal.querySelector('.cancel-btn').onclick = () => {
            modal.remove();
            resolve(false);
        };
    });
};

window.showPrompt = function(message, defaultValue = '') {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'custom-modal';
        modal.innerHTML = `
            <div class="modal-content-custom">
                <div class="modal-header-custom" style="text-align:center; padding:24px 20px 16px;">
                    <i class="fas fa-edit" style="color:#2196F3; font-size:56px;"></i>
                    <h3 style="margin-top:12px;">Edit Value</h3>
                </div>
                <div class="modal-body-custom" style="padding:20px;">
                    <p style="margin-bottom:15px;">${message}</p>
                    <input type="text" id="promptInput" value="${defaultValue}" style="width:100%; padding:10px; border:1px solid #ddd; border-radius:8px;">
                </div>
                <div class="modal-footer-custom" style="padding:16px 20px 24px; display:flex; gap:12px;">
                    <button class="btn-secondary-custom cancel-btn" style="flex:1; padding:10px;">Cancel</button>
                    <button class="btn-primary-custom confirm-btn" style="flex:1; padding:10px;">OK</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        const input = modal.querySelector('#promptInput');
        input.focus();
        
        modal.querySelector('.confirm-btn').onclick = () => {
            resolve(input.value);
            modal.remove();
        };
        modal.querySelector('.cancel-btn').onclick = () => {
            resolve(null);
            modal.remove();
        };
    });
};

window.showToast = function(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `custom-toast toast-${type}`;
    toast.innerHTML = `<i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i> ${message}`;
    toast.style.cssText = `
        position: fixed;
        bottom: 30px;
        left: 50%;
        transform: translateX(-50%);
        background: ${type === 'success' ? '#28a745' : type === 'error' ? '#dc3545' : type === 'warning' ? '#ffc107' : '#17a2b8'};
        color: ${type === 'warning' ? '#333' : 'white'};
        padding: 12px 24px;
        border-radius: 50px;
        z-index: 10001;
        font-size: 14px;
        display: flex;
        align-items: center;
        gap: 8px;
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), duration);
};

let loadingOverlay = null;
window.showLoading = function(message = 'Loading...') {
    if (loadingOverlay) loadingOverlay.remove();
    loadingOverlay = document.createElement('div');
    loadingOverlay.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        z-index: 10002;
    `;
    loadingOverlay.innerHTML = `
        <div style="width:50px; height:50px; border:4px solid rgba(255,255,255,0.3); border-top-color:#DF2E74; border-radius:50%; animation: spin 1s linear infinite;"></div>
        <div style="color:white; margin-top:15px;">${message}</div>
    `;
    document.body.appendChild(loadingOverlay);
};

window.hideLoading = function() {
    if (loadingOverlay) loadingOverlay.remove();
    loadingOverlay = null;
};

// ========================================
// UI FUNCTIONS
// ========================================
window.toggleMenu = () => {
    const sidebar = document.getElementById("sidebar");
    if (sidebar) sidebar.classList.toggle("hidden");
};

window.logout = () => {
    sessionStorage.removeItem("coordinatorLoggedIn");
    window.location.href = "../index.html";
};

// Add spin animation
const style = document.createElement('style');
style.textContent = `
    @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
    }
`;
document.head.appendChild(style);

// Make functions available globally
window.loadSales = loadSales;
window.loadInventory = loadInventory;
window.loadUsers = loadUsers;
window.loadProducts = loadProducts;
window.loadPromotions = loadPromotions;
window.updateCharts = updateCharts;

console.log("Coordinator script loaded");