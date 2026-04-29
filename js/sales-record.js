import { initializeApp } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-auth.js";
import { getFirestore, collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/12.12.0/firebase-firestore.js";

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
let salesData = [];
let salesChart = null;

// Master products for SKU to ItemNo conversion
let masterProducts = [];

// ========================================
// LOAD MASTER PRODUCTS FROM JSON
// ========================================
async function loadMasterProducts() {
    try {
        const response = await fetch(`../.js/json/products.json?v=${Date.now()}`);
        if (!response.ok) throw new Error('Failed to load products.json');
        const data = await response.json();
        masterProducts = Array.isArray(data) ? data : (data.products || []);
        console.log(`Loaded ${masterProducts.length} master products for sales-record`);
    } catch (error) {
        console.error('Error loading master products:', error);
        masterProducts = [];
    }
}

// Helper: Get Item No from SKU
function getProductItemNo(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    return product ? product.itemNo : sku;
}

// Helper: Get display name from SKU
function getProductDisplayName(sku) {
    const product = masterProducts.find(p => p.sku === sku);
    if (product) {
        return product.name || sku;
    }
    return sku;
}

onAuthStateChanged(auth, async (user) => {
    if (!user && !window.location.pathname.includes("index.html")) {
        window.location.href = "../index.html";
        return;
    }
    
    if (user) {
        currentUser = user;
        await loadUserInfo();
        await loadMasterProducts();
        populateYearSelect();
        toggleDateInputs();
        loadSalesData();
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

function populateYearSelect() {
    const yearSelect = document.getElementById("yearSelect");
    if (!yearSelect) return;
    
    const currentYear = new Date().getFullYear();
    for (let year = currentYear - 5; year <= currentYear + 1; year++) {
        const option = document.createElement('option');
        option.value = year;
        option.textContent = year;
        if (year === currentYear) option.selected = true;
        yearSelect.appendChild(option);
    }
}

window.toggleDateInputs = function() {
    const period = document.getElementById("periodSelect").value;
    const monthGroup = document.getElementById("monthGroup");
    const yearGroup = document.getElementById("yearGroup");
    const dateRangeGroup = document.getElementById("dateRangeGroup");
    
    if (period === "monthly") {
        monthGroup.style.display = "block";
        yearGroup.style.display = "block";
        dateRangeGroup.style.display = "none";
    } else if (period === "yearly") {
        monthGroup.style.display = "none";
        yearGroup.style.display = "block";
        dateRangeGroup.style.display = "none";
    } else if (period === "custom") {
        monthGroup.style.display = "none";
        yearGroup.style.display = "none";
        dateRangeGroup.style.display = "block";
    } else {
        monthGroup.style.display = "none";
        yearGroup.style.display = "block";
        dateRangeGroup.style.display = "none";
    }
};

async function loadSalesData() {
    try {
        const q = query(
            collection(db, "sales"),
            where("userId", "==", currentUser.uid)
        );
        
        const snapshot = await getDocs(q);
        salesData = [];
        
        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            data.id = docSnap.id;
            salesData.push(data);
        });
        
        // Sort by date
        salesData.sort((a, b) => new Date(a.date) - new Date(b.date));
        
        applyFilter();
        
    } catch (e) {
        console.error("Error loading sales:", e);
    }
}

window.applyFilter = async function() {
    const period = document.getElementById("periodSelect").value;
    let filtered = [...salesData];
    let dateRange = {};
    
    if (period === "daily") {
        const year = document.getElementById("yearSelect").value;
        dateRange = getYearRange(year);
    } else if (period === "monthly") {
        const year = document.getElementById("yearSelect").value;
        const month = document.getElementById("monthSelect").value;
        dateRange = getMonthRange(year, month);
    } else if (period === "yearly") {
        const year = document.getElementById("yearSelect").value;
        dateRange = getYearRange(year);
    } else if (period === "custom") {
        const fromDate = document.getElementById("fromDate").value;
        const toDate = document.getElementById("toDate").value;
        dateRange = { from: fromDate, to: toDate };
    }
    
    if (dateRange.from) {
        filtered = filtered.filter(sale => sale.date >= dateRange.from);
    }
    if (dateRange.to) {
        filtered = filtered.filter(sale => sale.date <= dateRange.to);
    }
    
    displaySalesData(filtered);
    updateChart(filtered, period, dateRange);
    updateStats(filtered);
};

function getYearRange(year) {
    return {
        from: `${year}-01-01`,
        to: `${year}-12-31`
    };
}

function getMonthRange(year, month) {
    const lastDay = new Date(year, month, 0).getDate();
    return {
        from: `${year}-${month.padStart(2, '0')}-01`,
        to: `${year}-${month.padStart(2, '0')}-${lastDay}`
    };
}

function displaySalesData(data) {
    const tbody = document.getElementById("recordTbody");
    if (!tbody) return;
    
    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No sales records found for this period</td>' + '</tr>';
        document.getElementById("footerTotal").innerHTML = "₱0";
        return;
    }
    
    tbody.innerHTML = "";
    let total = 0;
    
    data.forEach(sale => {
        total += sale.gross;
        // Convert SKU to Item No for display
        const itemNo = getProductItemNo(sale.model);
        const displayName = getProductDisplayName(sale.model);
        
        tbody.innerHTML += `
            <tr>
                <td>${sale.date}</td>
                <td>
                    <strong>${escapeHtml(itemNo)}</strong>
                    ${displayName !== itemNo ? `<br><span style="font-size: 11px; color: #888;">${escapeHtml(displayName.substring(0, 40))}</span>` : ''}
                 </td>
                <td>${sale.qty}</td>
                <td>₱${sale.srp.toLocaleString()}</td>
                <td>₱${sale.gross.toLocaleString()}</td>
            </tr>
        `;
    });
    
    document.getElementById("footerTotal").innerHTML = `₱${total.toLocaleString()}`;
}

// Helper function to escape HTML
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function updateChart(data, period, dateRange) {
    if (salesChart) {
        salesChart.destroy();
    }
    
    const ctx = document.getElementById('salesChart').getContext('2d');
    let chartData = {};
    
    if (period === "monthly") {
        // Group by day
        data.forEach(sale => {
            const day = sale.date.split('-')[2];
            if (!chartData[day]) chartData[day] = 0;
            chartData[day] += sale.gross;
        });
    } else if (period === "yearly") {
        // Group by month
        data.forEach(sale => {
            const month = sale.date.split('-')[1];
            const monthName = getMonthName(month);
            if (!chartData[monthName]) chartData[monthName] = 0;
            chartData[monthName] += sale.gross;
        });
    } else {
        // Group by date
        data.forEach(sale => {
            if (!chartData[sale.date]) chartData[sale.date] = 0;
            chartData[sale.date] += sale.gross;
        });
    }
    
    const labels = Object.keys(chartData).sort();
    const values = labels.map(label => chartData[label]);
    
    salesChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Sales Amount (₱)',
                data: values,
                borderColor: '#DF2E74',
                backgroundColor: 'rgba(223, 46, 116, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    position: 'top',
                },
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

function getMonthName(month) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[parseInt(month) - 1];
}

function updateStats(data) {
    const totalSales = data.reduce((sum, sale) => sum + sale.gross, 0);
    const totalQuantity = data.reduce((sum, sale) => sum + sale.qty, 0);
    
    // Calculate average daily sales
    const uniqueDates = [...new Set(data.map(sale => sale.date))];
    const avgDaily = uniqueDates.length > 0 ? totalSales / uniqueDates.length : 0;
    
    document.getElementById("totalSales").innerHTML = `₱${totalSales.toLocaleString()}`;
    document.getElementById("totalQuantity").innerHTML = totalQuantity.toLocaleString();
    document.getElementById("avgDaily").innerHTML = `₱${avgDaily.toLocaleString()}`;
}

window.exportToCSV = function() {
    const period = document.getElementById("periodSelect").value;
    let filtered = [...salesData];
    let dateRange = {};
    
    if (period === "daily") {
        const year = document.getElementById("yearSelect").value;
        dateRange = getYearRange(year);
    } else if (period === "monthly") {
        const year = document.getElementById("yearSelect").value;
        const month = document.getElementById("monthSelect").value;
        dateRange = getMonthRange(year, month);
    } else if (period === "yearly") {
        const year = document.getElementById("yearSelect").value;
        dateRange = getYearRange(year);
    } else if (period === "custom") {
        const fromDate = document.getElementById("fromDate").value;
        const toDate = document.getElementById("toDate").value;
        dateRange = { from: fromDate, to: toDate };
    }
    
    if (dateRange.from) {
        filtered = filtered.filter(sale => sale.date >= dateRange.from);
    }
    if (dateRange.to) {
        filtered = filtered.filter(sale => sale.date <= dateRange.to);
    }
    
    // Create CSV content with Item No instead of SKU
    const headers = ['Date', 'Product Model (Item No)', 'Product Name', 'Quantity', 'Unit Price (₱)', 'Gross Amount (₱)'];
    const rows = filtered.map(sale => [
        sale.date,
        getProductItemNo(sale.model),
        getProductDisplayName(sale.model),
        sale.qty,
        sale.srp,
        sale.gross
    ]);
    
    const total = filtered.reduce((sum, sale) => sum + sale.gross, 0);
    rows.push(['', '', '', '', 'TOTAL:', total]);
    
    const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
    
    // Download file
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
    alert("Export complete!");
};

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