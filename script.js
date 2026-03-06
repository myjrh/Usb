// script.js
import { auth, db } from './firebase.js';
import { 
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import { 
  collection, doc, setDoc, getDoc, getDocs, addDoc, updateDoc, query, where, orderBy, onSnapshot 
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// ==================== UTILS ====================
function showMessage(msg, type = 'info') {
  alert(msg); // Simple; replace with toast later
}

// ==================== THEME TOGGLE ====================
const themeToggle = document.getElementById('themeToggle');
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    document.body.classList.toggle('dark');
    document.body.classList.toggle('light');
    const icon = themeToggle.querySelector('i');
    if (document.body.classList.contains('dark')) {
      icon.className = 'fas fa-moon';
    } else {
      icon.className = 'fas fa-sun';
    }
  });
}

// ==================== SIDEBAR ====================
const menuToggle = document.getElementById('menuToggle');
const closeSidebar = document.getElementById('closeSidebar');
const sidebar = document.getElementById('sidebar');
if (menuToggle) {
  menuToggle.addEventListener('click', () => sidebar.classList.add('active'));
}
if (closeSidebar) {
  closeSidebar.addEventListener('click', () => sidebar.classList.remove('active'));
}

// ==================== AUTH STATE & REDIRECT ====================
const protectedPages = ['dashboard.html', 'deposit.html', 'contact.html', 'terms.html'];
const currentPage = window.location.pathname.split('/').pop();

onAuthStateChanged(auth, async (user) => {
  if (user) {
    // User is signed in
    if (currentPage === 'login.html') {
      window.location.href = 'dashboard.html';
    }
    // Load user data if on dashboard
    if (currentPage === 'dashboard.html') {
      loadUserDashboard(user);
    }
    if (currentPage === 'deposit.html') {
      // any init
    }
  } else {
    // No user
    if (protectedPages.includes(currentPage)) {
      window.location.href = 'login.html';
    }
  }
});

// ==================== LOGIN / SIGNUP ====================
const authForm = document.getElementById('authForm');
if (authForm) {
  const toggleAuth = document.getElementById('toggleAuth');
  const authSubmit = document.getElementById('authSubmit');
  const authSwitchText = document.getElementById('authSwitchText');
  let isLogin = true;

  toggleAuth.addEventListener('click', (e) => {
    e.preventDefault();
    isLogin = !isLogin;
    authSubmit.textContent = isLogin ? 'Login' : 'Sign Up';
    authSwitchText.innerHTML = isLogin ? 
      "Don't have an account? <a href='#' id='toggleAuth'>Sign up</a>" : 
      "Already have an account? <a href='#' id='toggleAuth'>Login</a>";
    document.getElementById('toggleAuth').addEventListener('click', arguments.callee);
  });

  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;

    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        // Create user document in Firestore
        const userId = 'BX' + Math.floor(1000 + Math.random() * 9000); // simple ID
        await setDoc(doc(db, 'users', cred.user.uid), {
          email,
          userid: userId,
          balance: 0,
          createdAt: new Date().toISOString()
        });
      }
    } catch (error) {
      showMessage(error.message, 'error');
    }
  });
}

// ==================== DASHBOARD ====================
async function loadUserDashboard(user) {
  // Fetch user data
  const userDoc = await getDoc(doc(db, 'users', user.uid));
  const userData = userDoc.data();
  document.getElementById('welcomeName').textContent = user.email.split('@')[0];
  document.getElementById('userIdDisplay').textContent = userData.userid;
  document.getElementById('userBalance').textContent = `₹${userData.balance}`;

  // Load services for dropdown
  const servicesSnapshot = await getDocs(collection(db, 'services'));
  const serviceSelect = document.getElementById('serviceSelect');
  servicesSnapshot.forEach(doc => {
    const s = doc.data();
    const option = document.createElement('option');
    option.value = doc.id;
    option.textContent = `${s.name} - ₹${s.rate}/unit`;
    option.dataset.rate = s.rate;
    option.dataset.buyingPrice = s.buyingPrice;
    option.dataset.min = s.min;
    option.dataset.max = s.max;
    serviceSelect.appendChild(option);
  });

  // Price calculation on quantity change
  document.getElementById('quantity').addEventListener('input', calculatePrice);
  document.getElementById('serviceSelect').addEventListener('change', calculatePrice);
  document.getElementById('coupon').addEventListener('input', calculatePrice);

  async function calculatePrice() {
    const service = serviceSelect.selectedOptions[0];
    if (!service) return;
    const rate = parseFloat(service.dataset.rate);
    const qty = parseInt(document.getElementById('quantity').value) || 0;
    let price = rate * qty;

    // Coupon validation
    const couponCode = document.getElementById('coupon').value;
    if (couponCode) {
      const couponQuery = query(collection(db, 'coupons'), where('code', '==', couponCode), where('status', '==', 'active'));
      const couponSnap = await getDocs(couponQuery);
      if (!couponSnap.empty) {
        const coupon = couponSnap.docs[0].data();
        price = price * (1 - coupon.discountPercent / 100);
      }
    }
    document.getElementById('priceDisplay').textContent = `₹${price.toFixed(2)}`;
  }

  // Order submission
  document.getElementById('orderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const serviceId = serviceSelect.value;
    const serviceDoc = await getDoc(doc(db, 'services', serviceId));
    const service = serviceDoc.data();
    const link = document.getElementById('link').value;
    const qty = parseInt(document.getElementById('quantity').value);
    const couponCode = document.getElementById('coupon').value;
    let price = service.rate * qty;
    let discount = 0;

    if (couponCode) {
      const couponQuery = query(collection(db, 'coupons'), where('code', '==', couponCode), where('status', '==', 'active'));
      const couponSnap = await getDocs(couponQuery);
      if (!couponSnap.empty) {
        discount = couponSnap.docs[0].data().discountPercent;
        price = price * (1 - discount / 100);
      }
    }

    // Check balance
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    const userData = userDoc.data();
    if (userData.balance < price) {
      showMessage('Insufficient balance. Please deposit.', 'error');
      window.location.href = 'deposit.html';
      return;
    }

    // Deduct balance
    await updateDoc(doc(db, 'users', user.uid), {
      balance: userData.balance - price
    });

    // Create order
    const order = {
      userId: user.uid,
      service: service.name,
      link,
      quantity: qty,
      price,
      buyingPrice: service.buyingPrice * qty,
      profit: price - (service.buyingPrice * qty),
      status: 'pending',
      date: new Date().toISOString()
    };
    const orderRef = await addDoc(collection(db, 'orders'), order);

    // Notification
    await addDoc(collection(db, 'notifications'), {
      userId: user.uid,
      message: `Order #${orderRef.id} placed successfully.`,
      status: 'unread',
      date: new Date().toISOString()
    });

    // WhatsApp to admin
    const adminNumber = '6282298431688'; // replace with your admin WhatsApp
    const message = `New Order Request%0AUser: ${userData.userid}%0AService: ${service.name}%0AQuantity: ${qty}`;
    window.open(`https://wa.me/${adminNumber}?text=${message}`, '_blank');

    showMessage('Order placed!', 'success');
    loadOrderHistory(user.uid);
    document.getElementById('userBalance').textContent = `₹${userData.balance - price}`;
  });

  // Load order history
  async function loadOrderHistory(uid) {
    const q = query(collection(db, 'orders'), where('userId', '==', uid), orderBy('date', 'desc'));
    const snapshot = await getDocs(q);
    const tbody = document.querySelector('#orderTable tbody');
    tbody.innerHTML = '';
    snapshot.forEach(doc => {
      const o = doc.data();
      const row = tbody.insertRow();
      row.innerHTML = `<td>${o.service}</td><td>${o.link}</td><td>${o.quantity}</td><td>₹${o.price}</td><td>${o.status}</td><td>${new Date(o.date).toLocaleDateString()}</td>`;
    });
  }
  loadOrderHistory(user.uid);

  // Load notifications
  const notifQuery = query(collection(db, 'notifications'), where('userId', '==', user.uid), orderBy('date', 'desc'));
  onSnapshot(notifQuery, (snapshot) => {
    const list = document.getElementById('notificationsList');
    list.innerHTML = '';
    snapshot.forEach(doc => {
      const n = doc.data();
      const li = document.createElement('li');
      li.textContent = n.message;
      list.appendChild(li);
    });
    document.getElementById('notificationCount').textContent = snapshot.size;
  });
}

// ==================== DEPOSIT PAGE ====================
const depositForm = document.getElementById('depositForm');
if (depositForm) {
  depositForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const amount = document.getElementById('depositAmount').value;
    const upiLink = `upi://pay?pa=9019123302@fam&pn=Imran&am=${amount}&cu=INR`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiLink)}`;
    document.getElementById('qrImage').src = qrUrl;
    document.getElementById('qrContainer').style.display = 'block';
    window.tempDepositAmount = amount;
  });

  document.getElementById('paidBtn').addEventListener('click', async () => {
    const user = auth.currentUser;
    if (!user) return;
    const amount = parseFloat(window.tempDepositAmount);
    const deposit = {
      userId: user.uid,
      amount,
      status: 'pending',
      date: new Date().toISOString()
    };
    await addDoc(collection(db, 'deposits'), deposit);

    // WhatsApp to admin
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    const userData = userDoc.data();
    const adminNumber = '6282298431688';
    const message = `New Deposit Request%0AUser: ${userData.userid}%0AAmount: ${amount}`;
    window.open(`https://wa.me/${adminNumber}?text=${message}`, '_blank');

    showMessage('Deposit request sent. Awaiting approval.', 'success');
    document.getElementById('qrContainer').style.display = 'none';
  });
}

// ==================== CONTACT PAGE ====================
const contactForm = document.getElementById('contactForm');
if (contactForm) {
  contactForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const msg = document.getElementById('contactMessage').value;
    const adminNumber = '6282298431688';
    window.open(`https://wa.me/${adminNumber}?text=${encodeURIComponent(msg)}`, '_blank');
  });
}

// ==================== ADMIN PANEL ====================
const adminLoginForm = document.getElementById('adminLoginForm');
if (adminLoginForm) {
  adminLoginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('adminUsername').value;
    const password = document.getElementById('adminPassword').value;
    if (username === 'md admin' && password === '1316781hfw1') {
      sessionStorage.setItem('adminAuth', 'true');
      document.getElementById('adminLogin').style.display = 'none';
      document.getElementById('adminPanel').style.display = 'block';
      loadAdminDashboard();
    } else {
      showMessage('Invalid credentials', 'error');
    }
  });
}

if (sessionStorage.getItem('adminAuth') === 'true' && document.getElementById('adminPanel')) {
  document.getElementById('adminLogin').style.display = 'none';
  document.getElementById('adminPanel').style.display = 'block';
  loadAdminDashboard();
}

async function loadAdminDashboard() {
  // Load stats
  const ordersSnap = await getDocs(collection(db, 'orders'));
  let totalOrders = 0, totalRevenue = 0, totalCost = 0;
  ordersSnap.forEach(doc => {
    const o = doc.data();
    totalOrders++;
    totalRevenue += o.price;
    totalCost += o.buyingPrice;
  });
  document.getElementById('totalOrders').textContent = totalOrders;
  document.getElementById('totalRevenue').textContent = `₹${totalRevenue.toFixed(2)}`;
  document.getElementById('totalCost').textContent = `₹${totalCost.toFixed(2)}`;
  document.getElementById('totalProfit').textContent = `₹${(totalRevenue - totalCost).toFixed(2)}`;

  // Tabs
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
      document.getElementById(btn.dataset.tab + 'Tab').classList.add('active');
    });
  });

  // Load orders for admin
  loadAdminOrders();
  loadAdminDeposits();
  loadAdminServices();
  loadAdminCoupons();
}

async function loadAdminOrders() {
  const q = query(collection(db, 'orders'), orderBy('date', 'desc'));
  const snapshot = await getDocs(q);
  const tbody = document.querySelector('#adminOrdersTable tbody');
  tbody.innerHTML = '';
  snapshot.forEach(doc => {
    const o = doc.data();
    const row = tbody.insertRow();
    row.innerHTML = `<td>${doc.id}</td><td>${o.userId}</td><td>${o.service}</td><td>${o.quantity}</td><td>₹${o.price}</td><td>${o.status}</td>
      <td>
        <button class="btn btn-success complete-order" data-id="${doc.id}">Complete</button>
        <button class="btn btn-outline cancel-order" data-id="${doc.id}">Cancel</button>
      </td>`;
  });

  document.querySelectorAll('.complete-order').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      await updateDoc(doc(db, 'orders', id), { status: 'completed' });
      // Notify user
      const order = (await getDoc(doc(db, 'orders', id))).data();
      await addDoc(collection(db, 'notifications'), {
        userId: order.userId,
        message: `Order #${id} completed.`,
        status: 'unread',
        date: new Date().toISOString()
      });
      loadAdminOrders();
    });
  });

  document.querySelectorAll('.cancel-order').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      await updateDoc(doc(db, 'orders', id), { status: 'cancelled' });
      loadAdminOrders();
    });
  });
}

async function loadAdminDeposits() {
  const q = query(collection(db, 'deposits'), orderBy('date', 'desc'));
  const snapshot = await getDocs(q);
  const tbody = document.querySelector('#adminDepositsTable tbody');
  tbody.innerHTML = '';
  snapshot.forEach(doc => {
    const d = doc.data();
    const row = tbody.insertRow();
    row.innerHTML = `<td>${doc.id}</td><td>${d.userId}</td><td>₹${d.amount}</td><td>${d.status}</td>
      <td>${d.status === 'pending' ? '<button class="btn btn-success approve-deposit" data-id="'+doc.id+'" data-user="'+d.userId+'" data-amount="'+d.amount+'">Approve</button>' : ''}</td>`;
  });

  document.querySelectorAll('.approve-deposit').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const userId = btn.dataset.user;
      const amount = parseFloat(btn.dataset.amount);
      // Update deposit status
      await updateDoc(doc(db, 'deposits', id), { status: 'approved' });
      // Increase user balance
      const userRef = doc(db, 'users', userId);
      const userSnap = await getDoc(userRef);
      const userData = userSnap.data();
      await updateDoc(userRef, { balance: userData.balance + amount });
      // Notify user
      await addDoc(collection(db, 'notifications'), {
        userId,
        message: `Deposit of ₹${amount} approved.`,
        status: 'unread',
        date: new Date().toISOString()
      });
      loadAdminDeposits();
    });
  });
}

async function loadAdminServices() {
  const snapshot = await getDocs(collection(db, 'services'));
  const tbody = document.querySelector('#adminServicesTable tbody');
  tbody.innerHTML = '';
  snapshot.forEach(doc => {
    const s = doc.data();
    const row = tbody.insertRow();
    row.innerHTML = `<td>${s.name}</td><td>${s.rate}</td><td>${s.min}</td><td>${s.max}</td><td>${s.buyingPrice}</td>
      <td>
        <button class="btn btn-outline edit-service" data-id="${doc.id}">Edit</button>
        <button class="btn btn-outline delete-service" data-id="${doc.id}">Delete</button>
      </td>`;
  });

  document.getElementById('addServiceBtn').addEventListener('click', () => {
    document.getElementById('serviceForm').style.display = 'block';
  });
  document.getElementById('cancelServiceBtn').addEventListener('click', () => {
    document.getElementById('serviceForm').style.display = 'none';
  });

  document.getElementById('serviceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const service = {
      name: document.getElementById('serviceName').value,
      rate: parseFloat(document.getElementById('serviceRate').value),
      min: parseInt(document.getElementById('serviceMin').value),
      max: parseInt(document.getElementById('serviceMax').value),
      buyingPrice: parseFloat(document.getElementById('serviceBuyingPrice').value)
    };
    await addDoc(collection(db, 'services'), service);
    document.getElementById('serviceForm').style.display = 'none';
    loadAdminServices();
  });
}

async function loadAdminCoupons() {
  const snapshot = await getDocs(collection(db, 'coupons'));
  const tbody = document.querySelector('#adminCouponsTable tbody');
  tbody.innerHTML = '';
  snapshot.forEach(doc => {
    const c = doc.data();
    const row = tbody.insertRow();
    row.innerHTML = `<td>${c.code}</td><td>${c.discountPercent}%</td><td>${c.status}</td>
      <td>
        <button class="btn btn-outline disable-coupon" data-id="${doc.id}">Disable</button>
        <button class="btn btn-outline delete-coupon" data-id="${doc.id}">Delete</button>
      </td>`;
  });

  document.getElementById('addCouponBtn').addEventListener('click', () => {
    document.getElementById('couponForm').style.display = 'block';
  });
  document.getElementById('cancelCouponBtn').addEventListener('click', () => {
    document.getElementById('couponForm').style.display = 'none';
  });

  document.getElementById('couponForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const coupon = {
      code: document.getElementById('couponCode').value,
      discountPercent: parseFloat(document.getElementById('couponDiscount').value),
      status: document.getElementById('couponStatus').value,
      createdDate: new Date().toISOString()
    };
    await addDoc(collection(db, 'coupons'), coupon);
    document.getElementById('couponForm').style.display = 'none';
    loadAdminCoupons();
  });
}

// Logout
const logoutBtn = document.getElementById('logoutBtn');
if (logoutBtn) {
  logoutBtn.addEventListener('click', async () => {
    await signOut(auth);
    window.location.href = 'login.html';
  });
}