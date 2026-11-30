const STORAGE_KEYS = {
  cart: 'elZozeCart',
  orders: 'elZozeOrders',
  products: 'elZozeProducts',
  expenses: 'elZozeExpenses',
  discountTiers: 'elZozeDiscountTiers',
};
const supabaseConfig = window.EL_ZOZE_CONFIG || {};
const supabaseUrl = String(supabaseConfig.supabaseUrl || '').replace(/\/+$/, '');
const supabaseAnonKey = String(supabaseConfig.supabaseAnonKey || '');
const isCloudConfigured = Boolean(supabaseUrl && supabaseAnonKey);
const hasPartialCloudConfig = Boolean(supabaseUrl || supabaseAnonKey) && !isCloudConfigured;
let tenantContextPromise;
let tenantMembershipToken = '';
let tenantMembershipRole = '';
let requestedViewAfterLogin = null;

const defaultProducts = [
  {
    id: 'tshirt-heavy',
    name: 'أكياس تي شيرت تقيل',
    category: 'أكياس تسوق',
    description: 'مقاس كبير، خامة عملية للاستخدام اليومي.',
    color: '#b5c7ac',
    background: '#edf2e8',
    prices: { kg: 115, bundle: 32 },
  },
  {
    id: 'tshirt-light',
    name: 'أكياس تي شيرت خفيف',
    category: 'أكياس تسوق',
    description: 'خفيفة ومناسبة للمحلات والطلبات السريعة.',
    color: '#d8b795',
    background: '#f5eee5',
    prices: { kg: 92, bundle: 25 },
  },
  {
    id: 'garbage',
    name: 'أكياس قمامة رول',
    category: 'أكياس نظافة',
    description: 'رول عملي للاستخدام المنزلي والتجاري.',
    color: '#9eafb8',
    background: '#edf1f3',
    prices: { kg: 105, bundle: 30 },
  },
  {
    id: 'shopping-handle',
    name: 'أكياس يد مفرغة',
    category: 'أكياس تسوق',
    description: 'شكل أنيق ومناسب لتغليف المشتريات.',
    color: '#b99ebd',
    background: '#f2edf3',
    prices: { kg: 130, bundle: 38 },
  },
  {
    id: 'food-roll',
    name: 'أكياس حفظ الطعام',
    category: 'أكياس تغليف',
    description: 'شفافة لحفظ وتغليف المنتجات الغذائية.',
    color: '#d8c879',
    background: '#f5f2e3',
    prices: { kg: 122, bundle: 35 },
  },
  {
    id: 'sheets',
    name: 'مفرش سفرة رول',
    category: 'أكياس نظافة',
    description: 'رول سفرة عملي للمنازل والمطاعم.',
    color: '#d99c83',
    background: '#f6eee9',
    prices: { kg: 110, bundle: 33 },
  },
];

const unitNames = { kg: 'كيلو', bundle: 'ربطة', piece: 'قطعة' };
const statusNames = {
  pending: 'طلب جديد',
  accepted: 'قيد التجهيز',
  delivering: 'في الطريق',
  completed: 'تم التسليم',
  rejected: 'مرفوض',
};
const englishText = {
  'السلة': 'Cart',
  'فتح سلة التسوق': 'Open shopping cart',
  'التنقل بين التطبيقات': 'App navigation',
  'مساحة المندوب': 'Driver workspace',
  'طلبات التوصيل الجاهزة لفريقك، من الاستلام حتى التسليم.': 'Your team’s delivery queue, from pickup through delivery.',
  'تحديث الطلبات ↻': 'Refresh deliveries ↻',
  'بانتظار الاستلام': 'Ready for pickup',
  'معك للتوصيل': 'Out for delivery',
  'تم التسليم اليوم': 'Delivered today',
  'اتصال بالعميل': 'Call customer',
  'مهام التوصيل': 'Delivery tasks',
  'تواصل مع العميل من بيانات الطلب وأكّد الحالة عند كل خطوة.': 'Contact the customer using the order details and confirm each step.',
  'تحديث تلقائي': 'Auto refresh',
  'استلمت الشحنة وبدأت التوصيل': 'Picked up — start delivery',
  'تأكيد التسليم': 'Confirm delivery',
  'لا توجد مهام توصيل حاليًا.': 'No delivery tasks right now.',
  'تسجيل الدخول إلى حساب المندوب أولًا.': 'Sign in with a courier account first.',
  'واجهة المندوب متاحة لحسابات المندوبين فقط.': 'The driver workspace is only available to courier accounts.',
  'ملخص النشاط': 'Activity summary',
  'ملخص الطلبات': 'Order summary',
  'تفاصيل النشاط': 'Activity details',
  'أقسام البرنامج': 'Application sections',
  'نسخة تجريبية: المنتجات والأسعار أمثلة، والطلبات محفوظة على هذا الجهاز فقط؛ لم يتم ربط خادم أو قاعدة بيانات مشتركة بعد.':
    'Demo version: products and prices are samples. Orders are saved on this device only; no shared server or database is connected.',
  'جاري الاتصال بقاعدة البيانات المشتركة...': 'Connecting to the shared database...',
  'اختيارك العملي لكل يوم': 'A smarter choice for every day',
  'أكياس بجودة': 'Quality bags',
  'تعتمد عليها': 'you can rely on',
  'اختار النوع والكمية المناسبة، واطلبها لحد بابك.': 'Choose the type and quantity you need, and have it delivered.',
  'تصفح المنتجات': 'Browse products',
  'تجهيز سريع وتوصيل لباب البيت': 'Fast preparation and doorstep delivery',
  'متجرنا': 'Our store',
  'اختار اللي تحتاجه': 'Find what you need',
  'تصنيف المنتجات': 'Product categories',
  'ابحث عن منتج': 'Search products',
  'ابحث عن منتج...': 'Search products...',
  'الكل': 'All',
  'أكياس تسوق': 'Shopping bags',
  'أكياس نظافة': 'Cleaning bags',
  'أكياس تغليف': 'Packaging bags',
  'أكياس تي شيرت تقيل': 'Heavy T-shirt bags',
  'أكياس تي شيرت خفيف': 'Light T-shirt bags',
  'أكياس قمامة رول': 'Garbage bags on a roll',
  'أكياس يد مفرغة': 'Die-cut handle bags',
  'أكياس حفظ الطعام': 'Food storage bags',
  'مفرش سفرة رول': 'Table cover roll',
  'مقاس كبير، خامة عملية للاستخدام اليومي.': 'Large size, durable material for everyday use.',
  'خفيفة ومناسبة للمحلات والطلبات السريعة.': 'Lightweight bags for shops and quick orders.',
  'رول عملي للاستخدام المنزلي والتجاري.': 'Practical roll for home and commercial use.',
  'شكل أنيق ومناسب لتغليف المشتريات.': 'A neat look for packing purchases.',
  'شفافة لحفظ وتغليف المنتجات الغذائية.': 'Clear bags for storing and packing food.',
  'رول سفرة عملي للمنازل والمطاعم.': 'Practical table-cover roll for homes and restaurants.',
  'بالكيلو': 'Per kilogram',
  'بالربطة': 'Per bundle',
  'كيلو': 'kilogram',
  'ربطة': 'bundle',
  'قطعة': 'piece',
  'قطعة فقط': 'Piece only',
  'كيلو وربطة وقطعة': 'Kilogram, bundle, and piece',
  'أسعار الجملة والتكلفة والمخزون': 'Wholesale, cost, and stock',
  'جملة / كيلو': 'Wholesale / kg',
  'جملة / ربطة': 'Wholesale / bundle',
  'جملة / قطعة': 'Wholesale / piece',
  'تكلفة / كيلو': 'Cost / kg',
  'تكلفة / ربطة': 'Cost / bundle',
  'تكلفة / قطعة': 'Cost / piece',
  'مخزون الكيلو': 'Kilogram stock',
  'مخزون الربطات': 'Bundle stock',
  'مخزون القطع': 'Piece stock',
  'المخزون حسب وحدة البيع': 'Inventory by sales unit',
  'عدّل الكميات من نموذج المنتج؛ قبول الطلب يخصم المخزون في قاعدة البيانات.':
    'Edit quantities in the product form; accepting an order deducts stock in the database.',
  'الحسابات': 'Accounting',
  'المخزون': 'Inventory',
  'المبيعات المكتملة': 'Completed sales',
  'تكلفة البضاعة': 'Cost of goods',
  'المصروفات': 'Expenses',
  'صافي الربح التقديري': 'Estimated net profit',
  'تسجيل مصروف': 'Record an expense',
  'البيان': 'Description',
  'التصنيف': 'Category',
  'المبلغ (ج.م)': 'Amount (EGP)',
  'التاريخ': 'Date',
  'حفظ المصروف': 'Save expense',
  'لا توجد مصروفات مسجلة.': 'No expenses recorded.',
  'نقل، إيجار، أجور...': 'Transport, rent, wages...',
  'المدير الذكي': 'Smart manager',
  'اسأل عن أرقام تجارتك': 'Ask about your business',
  'إجابات مباشرة من البيانات المحمّلة في البرنامج فقط؛ لا نرسل بياناتك لأي خدمة خارجية.':
    'Answers use only data loaded in this app; your data is never sent to an external service.',
  'أسئلة مقترحة': 'Suggested questions',
  'مبيعات النهارده': 'Today’s sales',
  'أعلى منتج ربحًا': 'Most profitable product',
  'مخزون يحتاج شراء': 'Stock to reorder',
  'تقرير الشهر': 'Monthly report',
  'اكتب سؤالك عن المبيعات أو المخزون': 'Ask about sales or inventory',
  'مثال: كام بعت النهارده؟': 'Example: How much did we sell today?',
  'اسأل المساعد': 'Ask assistant',
  'تحليل محلي للمبيعات والمخزون — لا تُرسل بياناتك إلى خدمة ذكاء اصطناعي خارجية.':
    'Local sales and inventory analysis — your data is not sent to an external AI service.',
  'تحديث التحليل': 'Refresh insights',
  'مبيعات آخر ٣٠ يومًا': 'Sales in the last 30 days',
  'مقارنة بالـ٣٠ يومًا السابقة': 'Compared with the previous 30 days',
  'الأصناف المباعة': 'Units sold',
  'أصناف تحتاج متابعة': 'Items to review',
  'الأكثر مبيعًا': 'Best sellers',
  'اقتراح إعادة الطلب': 'Suggested reorder',
  'الاقتراح مبني على مبيعات آخر ٣٠ يومًا ومخزون مسجل، ويحتاج مراجعة صاحب المشروع.':
    'Suggestions use the last 30 days of sales and recorded stock; owner review is required.',
  'لا توجد مبيعات مكتملة كافية للتحليل.': 'There are no completed sales to analyze yet.',
  'أضف المخزون الحالي من تبويب المخزون لتفعيل التنبيهات.':
    'Record current inventory in the Inventory tab to enable stock alerts.',
  'بيانات المخزون غير مسجلة': 'Stock has not been recorded',
  'مخزون منخفض': 'Low stock',
  'إعادة الطلب المقترحة': 'Suggested reorder',
  'جديد': 'New',
  'اكتب مبلغًا صحيحًا أكبر من صفر.': 'Enter a valid amount greater than zero.',
  'اكتب كمية صحيحة؛ الربطات والقطع أعداد صحيحة بحد أقصى ١٠٠٠٠.':
    'Enter a valid quantity; bundles and pieces must be whole numbers, up to 10,000.',
  'الحد الأقصى للكمية في الطلب ١٠٠٠٠.': 'The maximum order quantity is 10,000.',
  'خصومات الجملة': 'Wholesale discounts',
  'شرائح خصم التاجر': 'Dealer discount tiers',
  'يُطبّق النظام أعلى خصم نشط يطابق وحدة البيع والكمية.':
    'The highest active discount matching the unit and quantity is applied.',
  'أقل كمية': 'Minimum quantity',
  'نسبة الخصم (%)': 'Discount (%)',
  'إضافة شريحة': 'Add tier',
  'طلب عادي': 'Regular order',
  'طلب تاجر / جملة — يحتاج تأكيد الإدارة': 'Wholesale order — requires admin confirmation',
  'نوع الطلب': 'Order type',
  'طلب جملة': 'Wholesale order',
  'تتبع الطلب': 'Track order',
  'متابعة الطلب': 'Order tracking',
  'اكتب رقم الطلب ورقم الموبايل المستخدم عند الطلب.':
    'Enter the order ID and the phone number used at checkout.',
  'رقم الطلب': 'Order ID',
  'عرض الحالة': 'Show status',
  'لا يوجد طلب مطابق؛ تأكد من رقم الطلب والموبايل.':
    'No matching order; check the order ID and phone number.',
  'لا يمكن تتبع الطلبات في النسخة المحلية إلا على هذا الجهاز.':
    'Local demo orders can only be tracked on this device.',
  'أضف للسلة +': 'Add to cart +',
  'مفيش منتجات مطابقة لبحثك.': 'No products match your search.',
  'السلة لسه فاضية. اختار المنتجات اللي محتاجها.': 'Your cart is empty. Browse the products to get started.',
  'للطلب والاستفسار، اترك بياناتك عند إتمام الطلب.': 'Leave your details at checkout to place an order or ask a question.',
  'تطبيق EL ZOZE ADMIN': 'EL ZOZE ADMIN APP',
  'لوحة الإدارة': 'Admin dashboard',
  'أدر المنتجات والأسعار، وراجع طلبات العملاء.': 'Manage products and prices, and review customer orders.',
  'تحديث العرض ↻': 'Refresh view ↻',
  'أقسام الإدارة': 'Admin sections',
  'الطلبات': 'Orders',
  'المنتجات والأسعار': 'Products & prices',
  'كل الطلبات': 'All orders',
  'طلبات جديدة': 'New orders',
  'قيمة الطلبات': 'Order value',
  'الطلبات الواردة': 'Incoming orders',
  'عرض:': 'Show:',
  'جديدة': 'New',
  'قيد التجهيز': 'Preparing',
  'في الطريق': 'Out for delivery',
  'مكتملة': 'Completed',
  'مرفوضة': 'Rejected',
  'منتجات المتجر': 'Store products',
  'أي تعديل هنا ينعكس على واجهة المتجر في هذا المتصفح.': 'Changes here appear in the store on this device.',
  'إضافة منتج +': 'Add product +',
  'مفيش منتجات مضافة. ابدأ بإضافة أول منتج للمتجر.': 'No products yet. Add the first item to your store.',
  'دخول الإدارة': 'Admin sign in',
  'سجّل الدخول بحساب مدير Supabase لمراجعة الطلبات وإدارة المنتجات.': 'Sign in with the Supabase admin account to manage products and orders.',
  'البريد الإلكتروني': 'Email address',
  'كلمة المرور': 'Password',
  'دخول آمن': 'Sign in securely',
  'تسجيل الدخول': 'Sign in',
  'تسجيل الخروج': 'Sign out',
  'متصل بقاعدة البيانات المشتركة.': 'Connected to the shared database.',
  'إعداد Supabase غير مكتمل؛ أدخل رابط المشروع والمفتاح العام في config.js.': 'Supabase is not fully configured. Add the project URL and public key to config.js.',
  'النسخة المحلية: لا يوجد ربط مشترك حتى الآن.': 'Local demo: shared database is not connected yet.',
  'تعذر الاتصال بقاعدة البيانات. تحقق من الإعدادات والاتصال.': 'Could not connect to the database. Check the configuration and connection.',
  'بيانات الدخول غير صحيحة أو لم يتم تفعيل المستخدم.': 'Sign-in failed or the user is not enabled.',
  'تعذر تحديث الجلسة. سجّل الدخول مرة أخرى.': 'Your session could not be refreshed. Sign in again.',
  'تم تسجيل الدخول.': 'Signed in.',
  'تم تسجيل الخروج.': 'Signed out.',
  'هذا الحساب غير مضاف كمدير في قاعدة البيانات.': 'This account is not authorized as an administrator.',
  'تم تسجيل المصروف.': 'Expense saved.',
  'تم حذف المصروف.': 'Expense deleted.',
  'الطلبات الواردة': 'Incoming orders',
  'مشترياتك': 'Your items',
  'سلة التسوق': 'Shopping cart',
  'إغلاق السلة': 'Close cart',
  'الإجمالي': 'Total',
  'إتمام الطلب': 'Checkout',
  'خطوة أخيرة': 'One last step',
  'بيانات التوصيل': 'Delivery details',
  'إغلاق': 'Close',
  'اكتب بياناتك عشان نقدر نجهز طلبك ونتواصل معاك.': 'Enter your details so we can prepare and deliver your order.',
  'الاسم بالكامل': 'Full name',
  'مثال: محمد أحمد': 'e.g. Alex Morgan',
  'رقم الموبايل': 'Phone number',
  'عنوان التوصيل': 'Delivery address',
  'المحافظة، المنطقة، الشارع، رقم العقار': 'City, area, street, building number',
  'طريقة الدفع': 'Payment method',
  'الدفع عند الاستلام': 'Cash on delivery',
  'محفظة إلكترونية': 'E-wallet',
  'تحويل يدوي — غير مربوط ببوابة دفع حاليًا': 'Manual transfer — no payment gateway connected',
  'إجمالي الطلب': 'Order total',
  'تأكيد الطلب': 'Place order',
  'كتالوج المتجر': 'Store catalog',
  'إضافة منتج': 'Add product',
  'تعديل المنتج': 'Edit product',
  'اسم الكيس': 'Product name',
  'التصنيف': 'Category',
  'وصف مختصر': 'Short description',
  'مقاس، خامة أو استخدام المنتج': 'Size, material, or product use',
  'صورة المنتج': 'Product image',
  'معاينة صورة المنتج': 'Product image preview',
  'إزالة الصورة': 'Remove image',
  'وحدة البيع': 'Sales unit',
  'كيلو وربطة': 'Kilogram and bundle',
  'كيلو فقط': 'Kilogram only',
  'ربطة فقط': 'Bundle only',
  'سعر الكيلو (ج.م)': 'Price per kilogram (EGP)',
  'سعر الربطة (ج.م)': 'Price per bundle (EGP)',
  'حفظ المنتج': 'Save product',
  'تعديل': 'Edit',
  'حذف': 'Delete',
  'طلب جديد': 'New order',
  'مرفوض': 'Rejected',
  'العميل:': 'Customer:',
  'الموبايل:': 'Phone:',
  'العنوان:': 'Address:',
  'الدفع:': 'Payment:',
  'المنتجات:': 'Items:',
  'قبول وتجهيز': 'Accept & prepare',
  'رفض الطلب': 'Reject order',
  'خرج للتوصيل': 'Send for delivery',
  'تأكيد التسليم': 'Confirm delivery',
  'تقليل الكمية': 'Decrease quantity',
  'زيادة الكمية': 'Increase quantity',
  'مفيش طلبات هنا لسه. الطلبات الجديدة هتظهر في القائمة دي.': 'No orders here yet. New orders will appear in this list.',
  'اتضاف المنتج للسلة.': 'Added to cart.',
  'أضف منتجات للسلة الأول.': 'Add products to the cart first.',
  'تعذر قراءة البيانات المحفوظة في هذا المتصفح.': 'Could not read the data saved in this browser.',
  'تعذر حفظ البيانات. تحقق من مساحة التخزين في المتصفح.': 'Could not save data. Check your browser storage.',
  'اكتب رقم موبايل صحيح من ٨ إلى ١٥ رقم.': 'Enter a valid phone number with 8 to 15 digits.',
  'تم تسجيل الطلب، لكن تعذر تفريغ السلة المحفوظة.': 'The order was saved, but the saved cart could not be cleared.',
  'تمت إضافة شريحة الخصم.': 'Discount tier added.',
  'تم حذف شريحة الخصم.': 'Discount tier deleted.',
  'لم تُضف شرائح خصم بعد.': 'No discount tiers have been added yet.',
  'تحقق من الكمية ونسبة الخصم؛ الربطات والقطع أعداد صحيحة.':
    'Check the quantity and discount; bundles and pieces must be whole numbers.',
  'الأسعار الاختيارية يجب أن تكون أكبر من صفر أو تُترك فارغة.':
    'Optional prices must be greater than zero or left blank.',
  'أدخل مخزونًا صحيحًا؛ الربطات والقطع أعداد صحيحة.':
    'Enter valid stock; bundles and pieces must be whole numbers.',
  'المنتج غير موجود الآن. حدّث القائمة وحاول مرة أخرى.':
    'This product is no longer available. Refresh and try again.',
  'اكتب مبلغًا صحيحًا أكبر من صفر.': 'Enter a valid amount greater than zero.',
  'اختار ملف صورة صالح.': 'Choose a valid image file.',
  'حجم الصورة كبير. اختار صورة أقل من ١٠ ميجابايت.': 'Image is too large. Choose an image smaller than 10 MB.',
  'تعذر تجهيز الصورة في هذا المتصفح.': 'This browser could not process the image.',
  'تعذر فتح الصورة. جرّب ملف صورة آخر.': 'Could not open the image. Try another file.',
  'اكتب سعرًا صحيحًا لكل وحدة بيع مختارة.': 'Enter a valid price for each selected sales unit.',
  'تم تحديث المنتج والسعر.': 'Product and price updated.',
  'تمت إضافة المنتج للمتجر.': 'Product added to the store.',
  'تم حذف المنتج من المتجر.': 'Product removed from the store.',
  'هل تريد حذف': 'Delete',
  'بالكيلو فقط': 'Kilogram only',
  'بالربطة فقط': 'Bundle only',
  'مفيش منتجات مضافة. ابدأ بإضافة أول منتج للمتجر.': 'No products yet. Add the first item to your store.',
};
const arabicText = Object.fromEntries(
  Object.entries(englishText).map(([arabic, english]) => [english, arabic])
);

const elements = {
  categoryList: document.querySelector('#category-list'),
  productGrid: document.querySelector('#product-grid'),
  productSearch: document.querySelector('#product-search'),
  cartCount: document.querySelector('#cart-count'),
  cartDrawer: document.querySelector('#cart-drawer'),
  cartItems: document.querySelector('#cart-items'),
  cartTotal: document.querySelector('#cart-total'),
  drawerBackdrop: document.querySelector('#drawer-backdrop'),
  checkoutDialog: document.querySelector('#checkout-dialog'),
  checkoutForm: document.querySelector('#checkout-form'),
  checkoutTotal: document.querySelector('#checkout-total'),
  ordersList: document.querySelector('#orders-list'),
  orderFilter: document.querySelector('#order-filter'),
  adminProductGrid: document.querySelector('#admin-product-grid'),
  inventoryGrid: document.querySelector('#inventory-grid'),
  expenseForm: document.querySelector('#expense-form'),
  expenseList: document.querySelector('#expense-list'),
  discountForm: document.querySelector('#discount-form'),
  discountTierList: document.querySelector('#discount-tier-list'),
  ownerAiForm: document.querySelector('#owner-ai-form'),
  ownerAiQuestion: document.querySelector('#owner-ai-question'),
  ownerAiAnswer: document.querySelector('#owner-ai-answer'),
  trackingDialog: document.querySelector('#tracking-dialog'),
  trackingForm: document.querySelector('#tracking-form'),
  trackingResult: document.querySelector('#tracking-result'),
  productDialog: document.querySelector('#product-dialog'),
  productForm: document.querySelector('#product-form'),
  productImage: document.querySelector('#product-image'),
  imagePreview: document.querySelector('#image-preview'),
  productUnits: document.querySelector('#product-units'),
  languageToggle: document.querySelector('#language-toggle'),
  connectionNotice: document.querySelector('#connection-notice'),
  adminAuthButton: document.querySelector('#admin-auth-button'),
  adminLoginDialog: document.querySelector('#admin-login-dialog'),
  adminLoginForm: document.querySelector('#admin-login-form'),
  adminLoginError: document.querySelector('#admin-login-error'),
  toast: document.querySelector('#toast'),
  driverView: document.querySelector('#driver-view'),
  driverOrders: document.querySelector('#driver-orders'),
};

let activeCategory = 'الكل';
let currentLanguage = localStorage.getItem('elZozeLanguage') || 'ar';
let products = isCloudConfigured ? [] : loadStored(STORAGE_KEYS.products, defaultProducts);
let cart = loadStored(STORAGE_KEYS.cart, []);
let orders = isCloudConfigured ? [] : loadStored(STORAGE_KEYS.orders, []);
let expenses = isCloudConfigured ? [] : loadStored(STORAGE_KEYS.expenses, []);
let discountTiers = isCloudConfigured ? [] : loadStored(STORAGE_KEYS.discountTiers, []);
let toastTimeout;
let editingProductId = null;
let draftProductImage = '';
let adminSession = loadAdminSession();
let refreshTimer;

function loadStored(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    console.error(`تعذر تحميل بيانات ${key}:`, error);
    showToast('تعذر قراءة البيانات المحفوظة في هذا المتصفح.');
    return fallback;
  }
}

function saveStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`تعذر حفظ بيانات ${key}:`, error);
    showToast('تعذر حفظ البيانات. تحقق من مساحة التخزين في المتصفح.');
    return false;
  }
}

function loadAdminSession() {
  try {
    const stored = sessionStorage.getItem('elZozeAdminSession');
    return stored ? JSON.parse(stored) : null;
  } catch (error) {
    console.error('تعذر قراءة جلسة الإدارة:', error);
    return null;
  }
}

function saveAdminSession(session, tenantId = adminSession?.tenantId) {
  adminSession = {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: Date.now() + Number(session.expires_in || 3600) * 1000,
    tenantId,
  };
  try {
    sessionStorage.setItem('elZozeAdminSession', JSON.stringify(adminSession));
  } catch (error) {
    adminSession = null;
    console.error('تعذر حفظ جلسة الإدارة:', error);
    throw new Error('تعذر حفظ جلسة الدخول في هذا المتصفح.');
  }
}

function clearAdminSession() {
  adminSession = null;
  tenantMembershipToken = '';
  tenantMembershipRole = '';
  try {
    sessionStorage.removeItem('elZozeAdminSession');
  } catch (error) {
    console.error('تعذر إنهاء جلسة الإدارة:', error);
  }
  updateAdminAuthButton();
}

function updateAdminAuthButton() {
  if (!elements.adminAuthButton) return;
  elements.adminAuthButton.hidden = !isCloudConfigured;
  elements.adminAuthButton.textContent = adminSession?.refreshToken
    ? 'تسجيل الخروج'
    : 'تسجيل الدخول';
  applyLanguageToDom();
}

function setConnectionNotice(message) {
  const icon = elements.connectionNotice.querySelector('span');
  elements.connectionNotice.replaceChildren(icon, document.createTextNode(message));
  applyLanguageToDom();
}

async function supabaseRequest(path, { method = 'GET', body, token, prefer } = {}) {
  if (!isCloudConfigured) throw new Error('Supabase غير مهيأ.');
  const headers = {
    apikey: supabaseAnonKey,
    Authorization: `Bearer ${token || supabaseAnonKey}`,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(`${supabaseUrl}/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const responseText = await response.text();
  let payload = null;
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = responseText;
    }
  }
  if (!response.ok) {
    const message = typeof payload === 'string'
      ? payload
      : payload?.message || payload?.msg || payload?.error_description || response.statusText;
    throw new Error(`Supabase ${response.status}: ${message}`);
  }
  return payload;
}

async function getTenantContext() {
  const requestedSlug = new URLSearchParams(window.location.search).get('shop');
  const tenantSlug = String(requestedSlug || supabaseConfig.tenantSlug || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{3,48}$/.test(tenantSlug)) {
    throw new Error('معرّف المتجر غير صالح. تحقق من رابط المتجر أو إعداد tenantSlug.');
  }
  if (!tenantContextPromise) {
    tenantContextPromise = supabaseRequest('rest/v1/rpc/get_public_tenant', {
      method: 'POST',
      body: { p_slug: tenantSlug },
    }).then((tenant) => {
      if (!tenant?.id || tenant.slug !== tenantSlug) {
        throw new Error(`لم يتم العثور على متجر صالح بالمعرّف ${tenantSlug}.`);
      }
      return tenant;
    }).catch((error) => {
      tenantContextPromise = null;
      throw error;
    });
  }
  return tenantContextPromise;
}

async function ensureTenantMembership(token) {
  const tenant = await getTenantContext();
  if (adminSession.tenantId && adminSession.tenantId !== tenant.id) {
    throw new Error('جلسة الإدارة لا تخص هذا المتجر. سجّل الدخول مرة أخرى.');
  }
  if (tenantMembershipToken === token) return tenantMembershipRole;
  const memberships = await supabaseRequest(
    `rest/v1/tenant_members?select=role&tenant_id=eq.${encodeURIComponent(tenant.id)}`,
    { token }
  );
  if (!Array.isArray(memberships) || !memberships.length) {
    throw new Error('هذا الحساب ليس عضوًا في المتجر المحدد.');
  }
  tenantMembershipToken = token;
  tenantMembershipRole = memberships[0].role;
  if (!adminSession.tenantId) adminSession.tenantId = tenant.id;
  return tenantMembershipRole;
}

async function supabaseAuthRequest(grantType, credentials) {
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=${grantType}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(credentials),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.msg || payload.error_description || payload.message || 'تعذر تسجيل الدخول.');
  }
  return payload;
}

async function getAdminToken() {
  if (!adminSession?.refreshToken) throw new Error('سجّل الدخول إلى لوحة الإدارة أولًا.');
  let token;
  if (adminSession.accessToken && adminSession.expiresAt > Date.now() + 30000) {
    token = adminSession.accessToken;
  } else {
    try {
      const refreshed = await supabaseAuthRequest('refresh_token', {
        refresh_token: adminSession.refreshToken,
      });
      saveAdminSession(refreshed, adminSession.tenantId);
      token = adminSession.accessToken;
    } catch (error) {
      clearAdminSession();
      elements.adminLoginDialog.showModal();
      throw new Error(`تعذر تحديث الجلسة. سجّل الدخول مرة أخرى. ${error.message}`);
    }
  }
  await ensureTenantMembership(token);
  return token;
}

async function signInAdmin(event) {
  event.preventDefault();
  elements.adminLoginError.hidden = true;
  const formData = new FormData(elements.adminLoginForm);
  try {
    const session = await supabaseAuthRequest('password', {
      email: formData.get('email').trim(),
      password: formData.get('password'),
    });
    const tenant = await getTenantContext();
    const memberships = await supabaseRequest(
      `rest/v1/tenant_members?select=role&tenant_id=eq.${encodeURIComponent(tenant.id)}`,
      { token: session.access_token }
    );
    if (!Array.isArray(memberships) || !memberships.length) {
      throw new Error('هذا الحساب غير مضاف ضمن فريق المتجر المحدد.');
    }
    tenantMembershipToken = session.access_token;
    tenantMembershipRole = memberships[0].role;
    saveAdminSession(session, tenant.id);
    elements.adminLoginDialog.close();
    elements.adminLoginForm.reset();
    updateAdminAuthButton();
    showToast('تم تسجيل الدخول.');
    await refreshCloudOrders();
    if (['owner', 'admin', 'manager'].includes(tenantMembershipRole)) {
      await refreshCloudProducts();
      await refreshCloudExpenses(true);
      await refreshCloudDiscountTiers(true);
    }
    if (requestedViewAfterLogin) {
      const requestedView = requestedViewAfterLogin;
      requestedViewAfterLogin = null;
      await switchView(requestedView);
    }
  } catch (error) {
    console.error('تعذر تسجيل دخول الإدارة:', error);
    elements.adminLoginError.textContent = error.message || 'بيانات الدخول غير صحيحة أو لم يتم تفعيل المستخدم.';
    elements.adminLoginError.hidden = false;
  }
}

function createUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.random() * 16 | 0;
    return (character === 'x' ? random : (random & 3 | 8)).toString(16);
  });
}

function mapCloudProduct(row) {
  const prices = {};
  if (row.price_per_kg != null) prices.kg = Number(row.price_per_kg);
  if (row.price_per_bundle != null) prices.bundle = Number(row.price_per_bundle);
  if (row.price_per_piece != null) prices.piece = Number(row.price_per_piece);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description || '',
    image: row.image_url || '',
    color: '#a855f7',
    background: '#181727',
    prices,
    wholesalePrices: {
      kg: row.wholesale_price_per_kg == null ? null : Number(row.wholesale_price_per_kg),
      bundle: row.wholesale_price_per_bundle == null ? null : Number(row.wholesale_price_per_bundle),
      piece: row.wholesale_price_per_piece == null ? null : Number(row.wholesale_price_per_piece),
    },
    costs: {
      kg: row.cost_per_kg == null ? null : Number(row.cost_per_kg),
      bundle: row.cost_per_bundle == null ? null : Number(row.cost_per_bundle),
      piece: row.cost_per_piece == null ? null : Number(row.cost_per_piece),
    },
    stock: {
      kg: Number(row.stock_kg || 0),
      bundle: Number(row.stock_bundle || 0),
      piece: Number(row.stock_piece || 0),
    },
    inventoryTracked: row.stock_kg != null && row.stock_bundle != null && row.stock_piece != null,
  };
}

function mapCloudOrder(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: row.status,
    payment: row.payment_method,
    isWholesale: row.is_wholesale,
    discountTotal: Number(row.discount_total || 0),
    costTotal: Number(row.cost_total || 0),
    customer: {
      name: row.customer_name,
      phone: row.phone,
      address: row.address,
    },
    items: row.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      unit: item.unit,
      price: Number(item.price),
      costPrice: Number(item.costPrice || 0),
      quantity: Number(item.quantity),
    })),
    total: Number(row.total),
  };
}

async function refreshCloudProducts(silent = false) {
  try {
    const tenant = await getTenantContext();
    const hasTenantSession = adminSession?.refreshToken
      && ['owner', 'admin', 'manager'].includes(tenantMembershipRole)
      && (!adminSession.tenantId || adminSession.tenantId === tenant.id);
    const rows = hasTenantSession
      ? await supabaseRequest(
        `rest/v1/products?select=id,name,category,description,image_url,price_per_kg,price_per_bundle,price_per_piece,wholesale_price_per_kg,wholesale_price_per_bundle,wholesale_price_per_piece,cost_per_kg,cost_per_bundle,cost_per_piece,stock_kg,stock_bundle,stock_piece,active&active=eq.true&tenant_id=eq.${encodeURIComponent(tenant.id)}&order=created_at.desc`,
        { token: await getAdminToken() }
      )
      : await supabaseRequest('rest/v1/rpc/get_public_products', {
        method: 'POST',
        body: { p_tenant_id: tenant.id },
      });
    products = rows.map(mapCloudProduct);
    updateCartPrices();
    renderCategories();
    renderProducts();
    renderAdminProducts();
    renderInventory();
    setConnectionNotice('متصل بقاعدة البيانات المشتركة.');
    return true;
  } catch (error) {
    console.error('تعذر تحميل المنتجات من Supabase:', error);
    setConnectionNotice('تعذر الاتصال بقاعدة البيانات. تحقق من الإعدادات والاتصال.');
    if (!silent) showToast(`تعذر تحميل المنتجات: ${error.message}`);
    return false;
  }
}

async function refreshCloudOrders(silent = false) {
  try {
    const token = await getAdminToken();
    const tenant = await getTenantContext();
    const rows = await supabaseRequest(
      `rest/v1/orders?select=id,customer_name,phone,address,payment_method,is_wholesale,discount_total,cost_total,status,total,items,created_at,updated_at&tenant_id=eq.${encodeURIComponent(tenant.id)}&order=created_at.desc`,
      { token }
    );
    orders = rows.map(mapCloudOrder);
    renderOrders();
    return true;
  } catch (error) {
    console.error('تعذر تحميل الطلبات من Supabase:', error);
    if (!silent) showToast(`تعذر تحميل الطلبات: ${error.message}`);
    return false;
  }
}

async function refreshCloudExpenses(silent = false) {
  try {
    const token = await getAdminToken();
    const tenant = await getTenantContext();
    const rows = await supabaseRequest(
      `rest/v1/expenses?select=id,description,category,amount,occurred_at&tenant_id=eq.${encodeURIComponent(tenant.id)}&order=occurred_at.desc`,
      { token }
    );
    expenses = rows.map((row) => ({
      id: row.id,
      description: row.description,
      category: row.category,
      amount: Number(row.amount),
      occurredAt: row.occurred_at,
    }));
    renderAccounting();
    return true;
  } catch (error) {
    console.error('تعذر تحميل المصروفات من Supabase:', error);
    if (!silent) showToast(`تعذر تحميل المصروفات: ${error.message}`);
    return false;
  }
}

async function saveExpense(event) {
  event.preventDefault();
  const formData = new FormData(elements.expenseForm);
  const amount = Number(formData.get('amount'));
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast('اكتب مبلغًا صحيحًا أكبر من صفر.');
    return;
  }
  const expense = {
    id: isCloudConfigured ? createUuid() : `expense-${Date.now().toString(36)}`,
    description: formData.get('description').trim(),
    category: formData.get('category').trim(),
    amount,
    occurredAt: formData.get('occurredAt'),
  };
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      const tenant = await getTenantContext();
      await supabaseRequest('rest/v1/expenses', {
        method: 'POST',
        token,
        body: {
          id: expense.id,
          description: expense.description,
          category: expense.category,
          amount: expense.amount,
          occurred_at: expense.occurredAt,
          tenant_id: tenant.id,
        },
      });
    } catch (error) {
      console.error('تعذر حفظ المصروف في Supabase:', error);
      showToast(`تعذر حفظ المصروف: ${error.message}`);
      return;
    }
  } else {
    const nextExpenses = [expense, ...expenses];
    if (!saveStored(STORAGE_KEYS.expenses, nextExpenses)) return;
    expenses = nextExpenses;
  }
  if (isCloudConfigured) expenses = [expense, ...expenses];
  elements.expenseForm.reset();
  elements.expenseForm.elements.occurredAt.value = getLocalDateInputValue();
  renderAccounting();
  showToast('تم تسجيل المصروف.');
}

async function deleteExpense(expenseId) {
  const nextExpenses = expenses.filter((expense) => expense.id !== expenseId);
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      const tenant = await getTenantContext();
      await supabaseRequest(`rest/v1/expenses?id=eq.${encodeURIComponent(expenseId)}&tenant_id=eq.${encodeURIComponent(tenant.id)}`, {
        method: 'DELETE',
        token,
      });
    } catch (error) {
      console.error('تعذر حذف المصروف من Supabase:', error);
      showToast(`تعذر حذف المصروف: ${error.message}`);
      return;
    }
  } else {
    if (!saveStored(STORAGE_KEYS.expenses, nextExpenses)) return;
  }
  expenses = nextExpenses;
  renderAccounting();
  showToast('تم حذف المصروف.');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatNumber(value) {
  const locale = currentLanguage === 'ar' ? 'ar-EG' : 'en-EG';
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}

function formatMoney(value) {
  return `${formatNumber(value)} ${currentLanguage === 'ar' ? 'ج.م' : 'EGP'}`;
}

function getLocalDateInputValue() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function normalizePhone(phone) {
  const nonWesternDigits = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
  return String(phone)
    .replace(/[٠-٩۰-۹]/g, (digit) => String(nonWesternDigits.indexOf(digit) % 10))
    .replace(/\D/g, '');
}

function applyLanguageToDom() {
  const translations = currentLanguage === 'en' ? englishText : arabicText;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();

  while (node) {
    const text = node.nodeValue;
    const trimmed = text.trim();
    const translated = translations[trimmed];
    if (trimmed && translated) {
      node.nodeValue = text.replace(trimmed, translated);
    }
    node = walker.nextNode();
  }

  document.querySelectorAll('[placeholder], [aria-label], [title], [alt]').forEach((element) => {
    ['placeholder', 'aria-label', 'title', 'alt'].forEach((attribute) => {
      const value = element.getAttribute(attribute);
      if (value && translations[value]) element.setAttribute(attribute, translations[value]);
    });
  });
  elements.languageToggle.textContent = currentLanguage === 'ar' ? 'EN' : 'عربي';
  elements.languageToggle.setAttribute(
    'aria-label',
    currentLanguage === 'ar' ? 'Switch to English' : 'التبديل للعربية'
  );
}

function setLanguage(language) {
  currentLanguage = language;
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.body.dir = document.documentElement.dir;
  Object.assign(unitNames, language === 'ar'
    ? { kg: 'كيلو', bundle: 'ربطة', piece: 'قطعة' }
    : { kg: 'kg', bundle: 'bundle', piece: 'piece' });
  Object.assign(statusNames, language === 'ar'
    ? { pending: 'طلب جديد', accepted: 'قيد التجهيز', delivering: 'في الطريق', completed: 'تم التسليم', rejected: 'مرفوض' }
    : { pending: 'New order', accepted: 'Preparing', delivering: 'Out for delivery', completed: 'Delivered', rejected: 'Rejected' });

  try {
    localStorage.setItem('elZozeLanguage', language);
  } catch (error) {
    console.error('تعذر حفظ إعداد اللغة:', error);
    showToast('تعذر حفظ إعداد اللغة.');
  }

  elements.ownerAiAnswer.hidden = true;
  elements.ownerAiAnswer.textContent = '';
  applyLanguageToDom();
  const activeView = document.querySelector('.view.is-visible')?.id;
  document.title = activeView === 'driver-view'
    ? (language === 'ar' ? 'EL ZOZE DRIVER | مساحة المندوب' : 'EL ZOZE DRIVER | Driver')
    : activeView === 'admin-view'
      ? (language === 'ar' ? 'EL ZOZE ADMIN | لوحة الإدارة' : 'EL ZOZE ADMIN | Admin')
      : (language === 'ar' ? 'EL ZOZE BAGS | متجر الأكياس' : 'EL ZOZE BAGS | Store');
  renderCategories();
  renderProducts();
  renderCart();
  renderOrders();
  renderAdminProducts();
  renderInventory();
  renderAccounting();
  renderDiscountTiers();
}

function showToast(message) {
  if (!elements.toast) return;
  let translated = currentLanguage === 'en'
    ? englishText[message] || message
    : arabicText[message] || message;
  if (currentLanguage === 'en' && message.startsWith('تم تسجيل طلبك التجريبي رقم ')) {
    translated = `Demo order ${message.slice('تم تسجيل طلبك التجريبي رقم '.length).replace(/\.$/, '')} saved.`;
  } else if (currentLanguage === 'en' && message.startsWith('تم إرسال طلبك للإدارة للتأكيد. رقم الطلب: ')) {
    translated = `Order sent to the owner for confirmation. Order number: ${message.slice('تم إرسال طلبك للإدارة للتأكيد. رقم الطلب: '.length)}`;
  } else if (currentLanguage === 'en' && message.startsWith('تم تحديث حالة الطلب إلى: ')) {
    const status = message.slice('تم تحديث حالة الطلب إلى: '.length).replace(/\.$/, '');
    translated = `Order status updated to: ${englishText[status] || status}.`;
  }
  elements.toast.textContent = translated;
  elements.toast.classList.add('is-visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => {
    elements.toast.classList.remove('is-visible');
  }, 3200);
}

function renderCategories() {
  const categories = ['الكل', ...new Set(products.map((product) => product.category))];
  elements.categoryList.innerHTML = categories.map((category) => `
    <button class="category-chip ${category === activeCategory ? 'is-selected' : ''}"
      type="button" data-category="${escapeHtml(category)}"
      aria-pressed="${category === activeCategory}">
      ${escapeHtml(category)}
    </button>
  `).join('');
  applyLanguageToDom();
}

function renderProducts() {
  const searchTerm = elements.productSearch.value.trim().toLocaleLowerCase('ar');
  const visibleProducts = products.filter((product) => {
    const matchesCategory = activeCategory === 'الكل' || product.category === activeCategory;
    const searchableName = currentLanguage === 'en' ? englishText[product.name] || product.name : product.name;
    const searchableCategory = currentLanguage === 'en'
      ? englishText[product.category] || product.category
      : product.category;
    const matchesSearch = `${searchableName} ${searchableCategory}`.toLocaleLowerCase(currentLanguage).includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  if (!visibleProducts.length) {
    elements.productGrid.innerHTML = '<p class="empty-products">مفيش منتجات مطابقة لبحثك.</p>';
    applyLanguageToDom();
    return;
  }

  elements.productGrid.innerHTML = visibleProducts.map((product) => {
    const defaultUnit = product.prices.kg != null ? 'kg'
      : product.prices.bundle != null ? 'bundle' : 'piece';
    return `
    <article class="product-card" data-product-id="${product.id}">
      <div class="product-art" style="--art-bg:${product.background};--bag-color:${product.color}">
        <span class="product-category">${escapeHtml(product.category)}</span>
        ${product.image
          ? `<img class="product-photo" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" />`
          : '<div class="product-bag" aria-hidden="true"><span>EL<br>ZOZE</span></div>'}
      </div>
      <div class="product-info">
        <h3>${escapeHtml(product.name)}</h3>
        <p class="product-description">${escapeHtml(product.description)}</p>
        <div class="product-controls">
          <label class="visually-hidden" for="unit-${product.id}">
            ${currentLanguage === 'ar'
              ? `وحدة البيع لـ ${escapeHtml(product.name)}`
              : `Sales unit for ${escapeHtml(englishText[product.name] || product.name)}`}
          </label>
          <select class="unit-select" id="unit-${product.id}" data-unit-for="${product.id}">
            ${['kg', 'bundle', 'piece'].filter((unit) => product.prices[unit] != null).map((unit) =>
              `<option value="${unit}">${currentLanguage === 'ar' ? `بال${unitNames[unit]}` : `Per ${unitNames[unit]}`}</option>`
            ).join('')}
          </select>
          <label class="visually-hidden" for="quantity-${product.id}">
            ${currentLanguage === 'ar' ? `الكمية لـ ${escapeHtml(product.name)}` : `Quantity for ${escapeHtml(englishText[product.name] || product.name)}`}
          </label>
          <input class="quantity-input" id="quantity-${product.id}" data-quantity-for="${product.id}"
            type="number" min="${defaultUnit === 'kg' ? '0.001' : '1'}"
            step="${defaultUnit === 'kg' ? '0.001' : '1'}" max="10000" value="1" />
          <span class="product-price" data-price-for="${product.id}">
            ${formatMoney(product.prices[defaultUnit])}
            <small>/ ${unitNames[defaultUnit]}</small>
          </span>
        </div>
        <button class="add-button" type="button" data-add-product="${product.id}">أضف للسلة +</button>
      </div>
    </article>
  `;
  }).join('');
  applyLanguageToDom();
}

function renderAdminProducts() {
  if (!products.length) {
    elements.adminProductGrid.innerHTML = '<p class="empty-products">مفيش منتجات مضافة. ابدأ بإضافة أول منتج للمتجر.</p>';
    applyLanguageToDom();
    return;
  }

  elements.adminProductGrid.innerHTML = products.map((product) => {
    const prices = ['kg', 'bundle', 'piece']
      .filter((unit) => product.prices[unit] != null)
      .map((unit) => `<span>${unitNames[unit]}: ${formatMoney(product.prices[unit])}</span>`)
      .join('');
    const stock = ['kg', 'bundle', 'piece']
      .filter((unit) => product.prices[unit] != null)
      .map((unit) => `<span>${currentLanguage === 'ar' ? 'المخزون' : 'Stock'} ${unitNames[unit]}: ${formatNumber(product.stock?.[unit] || 0)}</span>`)
      .join('');
    const image = product.image
      ? `<img class="admin-product-image" src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" />`
      : '<div class="admin-product-placeholder" aria-hidden="true">▱</div>';

    return `
      <article class="admin-product-card">
        ${image}
        <div class="admin-product-body">
          <h3>${escapeHtml(product.name)}</h3>
          <span class="admin-product-category">${escapeHtml(product.category)}</span>
          <div class="admin-product-prices">${prices}</div>
          <div class="admin-product-prices">${stock}</div>
          <div class="admin-product-actions">
            <button type="button" data-edit-product="${escapeHtml(product.id)}">تعديل</button>
            <button class="danger" type="button" data-delete-product="${escapeHtml(product.id)}">حذف</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
  applyLanguageToDom();
}

function renderInventory() {
  if (!products.length) {
    elements.inventoryGrid.innerHTML = '<p class="empty-products">مفيش منتجات مضافة. ابدأ بإضافة أول منتج للمتجر.</p>';
    applyLanguageToDom();
    renderSmartInsights();
    return;
  }
  elements.inventoryGrid.innerHTML = products.map((product) => {
    const stock = product.stock || {};
    const values = ['kg', 'bundle', 'piece']
      .filter((unit) => product.prices[unit] != null)
      .map((unit) => {
        const quantity = Number(stock[unit] || 0);
        const label = currentLanguage === 'ar' ? `مخزون ${unitNames[unit]}` : `${unitNames[unit]} stock`;
        return `<span class="inventory-value ${quantity <= 0 ? 'is-low' : ''}">${label}: ${formatNumber(quantity)}</span>`;
      }).join('');
    return `<article class="inventory-card"><h3>${escapeHtml(product.name)}</h3><div class="inventory-values">${values}</div></article>`;
  }).join('');
  applyLanguageToDom();
  renderSmartInsights();
}

function renderSmartInsights() {
  const salesNode = document.querySelector('#insights-current-sales');
  if (!salesNode) return;

  const now = Date.now();
  const period = 30 * 24 * 60 * 60 * 1000;
  const currentStart = now - period;
  const previousStart = now - period * 2;
  const completedOrders = orders.filter((order) => order.status === 'completed');
  const currentOrders = completedOrders.filter((order) => {
    const time = new Date(order.createdAt).getTime();
    return Number.isFinite(time) && time >= currentStart && time <= now;
  });
  const previousOrders = completedOrders.filter((order) => {
    const time = new Date(order.createdAt).getTime();
    return Number.isFinite(time) && time >= previousStart && time < currentStart;
  });
  const revenue = (entries) => entries.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const currentRevenue = revenue(currentOrders);
  const previousRevenue = revenue(previousOrders);
  const changeNode = document.querySelector('#insights-sales-change');
  if (previousRevenue > 0) {
    const change = ((currentRevenue - previousRevenue) / previousRevenue) * 100;
    changeNode.textContent = `${change > 0 ? '+' : ''}${formatNumber(change)}%`;
    changeNode.classList.toggle('is-positive', change >= 0);
    changeNode.classList.toggle('is-negative', change < 0);
  } else {
    changeNode.textContent = currentRevenue > 0
      ? (currentLanguage === 'ar' ? 'جديد' : 'New')
      : '—';
    changeNode.classList.remove('is-positive', 'is-negative');
  }
  salesNode.textContent = formatMoney(currentRevenue);

  const soldByProductUnit = new Map();
  currentOrders.forEach((order) => order.items.forEach((item) => {
    const key = `${item.productId}:${item.unit}`;
    soldByProductUnit.set(key, (soldByProductUnit.get(key) || 0) + Number(item.quantity || 0));
  }));
  const bestSellers = [...soldByProductUnit.entries()]
    .map(([key, quantity]) => {
      const [productId, unit] = key.split(':');
      const product = products.find((entry) => entry.id === productId);
      const name = product && currentLanguage === 'en'
        ? (englishText[product.name] || product.name)
        : product?.name;
      return product ? { name, unit, quantity } : null;
    })
    .filter(Boolean)
    .sort((first, second) => second.quantity - first.quantity)
    .slice(0, 5);
  const unitsSold = [...soldByProductUnit.values()].reduce((sum, quantity) => sum + quantity, 0);
  document.querySelector('#insights-units-sold').textContent = formatNumber(unitsSold);
  const bestSellersNode = document.querySelector('#insights-best-sellers');
  if (!bestSellers.length) {
    bestSellersNode.innerHTML = `<p class="insight-empty">${currentLanguage === 'ar'
      ? 'لا توجد مبيعات مكتملة كافية للتحليل.'
      : 'There are no completed sales to analyze yet.'}</p>`;
  } else {
    const maximum = bestSellers[0].quantity;
    bestSellersNode.innerHTML = bestSellers.map((item) => `
      <div class="insight-row">
        <div class="insight-row-head">
          <span>${escapeHtml(item.name)} · ${unitNames[item.unit] || ''}</span>
          <strong>${formatNumber(item.quantity)}</strong>
        </div>
        <div class="insight-bar" aria-hidden="true">
          <span style="width:${Math.max(4, item.quantity / maximum * 100)}%"></span>
        </div>
      </div>
    `).join('');
  }

  const reorderSuggestions = [];
  products.forEach((product) => {
    if (!product.stock || typeof product.stock !== 'object' || product.inventoryTracked === false) return;
    Object.keys(product.prices).forEach((unit) => {
      const stock = Number(product.stock[unit]);
      if (!Number.isFinite(stock)) return;
      const sold = soldByProductUnit.get(`${product.id}:${unit}`) || 0;
      const dailySales = sold / 30;
      const configuredPoint = Number(product.reorderPoints && product.reorderPoints[unit]) || 0;
      const reorderPoint = Math.max(configuredPoint, dailySales * 14);
      if (stock > reorderPoint) return;
      const suggestedQuantity = dailySales > 0 ? Math.max(0, dailySales * 30 - stock) : 0;
      reorderSuggestions.push({
        name: currentLanguage === 'en' ? (englishText[product.name] || product.name) : product.name,
        unit,
        stock,
        suggestedQuantity,
      });
    });
  });
  document.querySelector('#insights-low-stock-count').textContent = formatNumber(reorderSuggestions.length);
  const reorderNode = document.querySelector('#insights-reorder-list');
  if (!reorderSuggestions.length) {
    reorderNode.innerHTML = `<p class="insight-empty">${currentLanguage === 'ar'
      ? 'أضف المخزون الحالي من تبويب المخزون لتفعيل التنبيهات.'
      : 'Record current inventory in the Inventory tab to enable stock alerts.'}</p>`;
  } else {
    reorderNode.innerHTML = reorderSuggestions.map((item) => `
      <div class="insight-reorder">
        <span>${escapeHtml(item.name)} · ${unitNames[item.unit] || ''}<br>
          ${currentLanguage === 'ar' ? 'المتاح' : 'Available'}: ${formatNumber(item.stock)}
        </span>
        <strong>${item.suggestedQuantity > 0
          ? `${currentLanguage === 'ar' ? 'اطلب' : 'Order'} ${formatNumber(item.suggestedQuantity)}`
          : (currentLanguage === 'ar' ? 'مخزون منخفض' : 'Low stock')}</strong>
      </div>
    `).join('');
  }
  applyLanguageToDom();
}

function getCompletedOrderCost(order) {
  const recordedTotal = Number(order.costTotal);
  if (Number.isFinite(recordedTotal) && recordedTotal > 0) return recordedTotal;
  if (!Array.isArray(order.items) || !order.items.length) return null;
  let total = 0;
  for (const item of order.items) {
    const cost = Number(item.costPrice);
    const quantity = Number(item.quantity);
    if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(quantity) || quantity <= 0) return null;
    total += cost * quantity;
  }
  return total > 0 ? total : null;
}

function getOwnerAiStockSummary() {
  const hasRecordedInventory = products.some((product) =>
    product.inventoryTracked === true
    || (product.inventoryTracked == null && product.stock && typeof product.stock === 'object')
  );
  if (!hasRecordedInventory) return { available: false, suggestions: [], untrackedProducts: products.length };

  const now = Date.now();
  const period = 30 * 24 * 60 * 60 * 1000;
  const recentOrders = orders.filter((order) => {
    if (order.status !== 'completed') return false;
    const createdAt = new Date(order.createdAt).getTime();
    return Number.isFinite(createdAt) && createdAt >= now - period && createdAt <= now;
  });
  const soldByProductUnit = new Map();
  recentOrders.forEach((order) => order.items.forEach((item) => {
    const key = `${item.productId}:${item.unit}`;
    soldByProductUnit.set(key, (soldByProductUnit.get(key) || 0) + Number(item.quantity || 0));
  }));
  const suggestions = [];
  let untrackedProducts = 0;
  products.forEach((product) => {
    if (!product.stock || typeof product.stock !== 'object' || product.inventoryTracked === false) {
      untrackedProducts += 1;
      return;
    }
    Object.keys(product.prices).forEach((unit) => {
      const stock = Number(product.stock[unit]);
      if (!Number.isFinite(stock)) return;
      const sold = soldByProductUnit.get(`${product.id}:${unit}`) || 0;
      const dailySales = sold / 30;
      const configuredPoint = Number(product.reorderPoints && product.reorderPoints[unit]) || 0;
      const reorderPoint = Math.max(configuredPoint, dailySales * 14);
      if (stock > reorderPoint) return;
      suggestions.push({
        name: product.name,
        unit,
        stock,
        suggestedQuantity: dailySales > 0 ? Math.max(0, dailySales * 30 - stock) : 0,
      });
    });
  });
  return { available: true, suggestions, untrackedProducts };
}

function getOwnerAiAnswer(question) {
  const normalized = question.toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').trim();
  const isArabic = currentLanguage === 'ar';
  const completedOrders = orders.filter((order) => order.status === 'completed');
  const monthlyQuestion = /(الشهر|شهري|تقرير|monthly|report)/i.test(normalized);
  const debtQuestion = /(ديون|دين|فلوس|مستحق|آجل|اجل|مديون|debt|owed|receivable)/i.test(normalized);
  if (debtQuestion) {
    return isArabic
      ? 'بيانات ديون العملاء غير مسجلة في النظام حتى الآن، لذلك لا أستطيع تحديد مَن عليه مبلغ بدقة.'
      : 'Customer debt data is not recorded in the system yet, so I cannot identify outstanding balances accurately.';
  }

  const profitQuestion = !monthlyQuestion
    && /(ربح|مكسب|بيكسب|مربح|profit|profitable|margin)/i.test(normalized);
  if (profitQuestion) {
    const profitByProduct = new Map();
    let salesWithoutCost = 0;
    completedOrders.forEach((order) => order.items.forEach((item) => {
      const cost = Number(item.costPrice);
      const price = Number(item.price);
      const quantity = Number(item.quantity);
      if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(price) || !Number.isFinite(quantity)) {
        salesWithoutCost += 1;
        return;
      }
      const key = item.productId || item.name;
      const current = profitByProduct.get(key) || { name: item.name, profit: 0 };
      current.profit += (price - cost) * quantity;
      profitByProduct.set(key, current);
    }));
    const ranked = [...profitByProduct.values()].sort((first, second) => second.profit - first.profit);
    if (!ranked.length) {
      return isArabic
        ? 'لا أستطيع حساب ربح الأصناف بعد: لا توجد مبيعات مكتملة بتكلفة شراء مسجلة لكل صنف. سجّل تكلفة المنتج قبل المقارنة.'
        : 'I cannot calculate product profit yet: completed sales need a recorded purchase cost for each item. Record product costs before comparing.';
    }
    const winner = ranked[0];
    const partialNote = salesWithoutCost
      ? (isArabic
        ? `\nتنبيه: استُبعدت ${formatNumber(salesWithoutCost)} بنود مبيعات لعدم توفر تكلفة مسجلة، لذا المقارنة جزئية.`
        : `\nNote: ${formatNumber(salesWithoutCost)} sales lines without recorded costs were excluded, so this comparison is partial.`)
      : '';
    return isArabic
      ? `أعلى هامش ربح إجمالي مسجّل: ${winner.name} بإجمالي ${formatMoney(winner.profit)} من المبيعات المكتملة. هذا قبل المصروفات.${partialNote}`
      : `Highest recorded gross profit: ${winner.name} at ${formatMoney(winner.profit)} from completed sales, before expenses.${partialNote}`;
  }

  const stockQuestion = /(مخزون|هتخلص|تنقص|ناقص|شراء|اعادة طلب|إعادة طلب|reorder|stock|restock)/i.test(normalized);
  if (stockQuestion) {
    const summary = getOwnerAiStockSummary();
    if (!summary.available) {
      return isArabic
        ? 'بيانات المخزون الحالية غير متاحة للتحليل. سجّل كميات الأصناف في تبويب المخزون أولًا.'
        : 'Current inventory data is not available for analysis. Record stock quantities in the Inventory tab first.';
    }
    if (!summary.suggestions.length) {
      return isArabic
        ? 'لا توجد أصناف تحت حد إعادة الطلب وفق المخزون ومبيعات آخر ٣٠ يومًا المسجلة.'
        : 'No items are below the reorder point based on recorded stock and the last 30 days of sales.';
    }
    const list = summary.suggestions.slice(0, 8).map((item) =>
      `${item.name} (${unitNames[item.unit]}): ${isArabic ? 'المتاح' : 'available'} ${formatNumber(item.stock)}`
      + (item.suggestedQuantity > 0
        ? ` — ${isArabic ? 'كمية مقترحة' : 'suggested'} ${formatNumber(item.suggestedQuantity)}`
        : '')
    ).join('\n');
    const partialNote = summary.untrackedProducts
      ? (isArabic
        ? `\nتنبيه: لم تُدرج ${formatNumber(summary.untrackedProducts)} أصناف لعدم تسجيل مخزونها.`
        : `\nNote: ${formatNumber(summary.untrackedProducts)} products were omitted because their stock is not recorded.`)
      : '';
    return `${isArabic ? 'أصناف تحتاج مراجعة:' : 'Items to review:'}\n${list}${partialNote}`;
  }

  if (monthlyQuestion) {
    const now = new Date();
    const monthOrders = completedOrders.filter((order) => {
      const completedAt = new Date(order.updatedAt || order.createdAt);
      return Number.isFinite(completedAt.getTime())
        && completedAt.getFullYear() === now.getFullYear()
        && completedAt.getMonth() === now.getMonth();
    });
    const monthExpenses = expenses.filter((expense) => {
      const date = new Date(`${expense.occurredAt}T00:00:00`);
      return Number.isFinite(date.getTime())
        && date.getFullYear() === now.getFullYear()
        && date.getMonth() === now.getMonth();
    });
    const revenue = monthOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    const expensesTotal = monthExpenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
    const knownCosts = monthOrders.map(getCompletedOrderCost);
    const costsComplete = knownCosts.every((cost) => cost != null);
    const costTotal = costsComplete ? knownCosts.reduce((sum, cost) => sum + cost, 0) : null;
    const report = isArabic
      ? `تقرير ${now.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })} من السجلات:\nالمبيعات المكتملة: ${formatMoney(revenue)} (${formatNumber(monthOrders.length)} طلب)\nالمصروفات المسجلة: ${formatMoney(expensesTotal)}`
      : `${now.toLocaleDateString('en-EG', { month: 'long', year: 'numeric' })} report from recorded data:\nCompleted sales: ${formatMoney(revenue)} (${formatNumber(monthOrders.length)} orders)\nRecorded expenses: ${formatMoney(expensesTotal)}`;
    if (costsComplete) {
      return `${report}\n${isArabic ? 'تكلفة البضاعة المسجلة' : 'Recorded cost of goods'}: ${formatMoney(costTotal)}\n${isArabic ? 'صافي تقديري بعد التكاليف والمصروفات' : 'Estimated net after costs and expenses'}: ${formatMoney(revenue - costTotal - expensesTotal)}`;
    }
    return `${report}\n${isArabic
      ? 'صافي الربح غير متاح: تكلفة الشراء غير مسجلة لكل الطلبات المكتملة.'
      : 'Net profit is unavailable: purchase cost is missing for some completed orders.'}`;
  }

  const todayQuestion = /(النهارده|اليوم|today|مبيعات|بعت|بعنا|sales)/i.test(normalized);
  if (todayQuestion) {
    const now = new Date();
    const todaysOrders = completedOrders.filter((order) => {
      const completedAt = new Date(order.updatedAt || order.createdAt);
      return Number.isFinite(completedAt.getTime())
        && completedAt.getFullYear() === now.getFullYear()
        && completedAt.getMonth() === now.getMonth()
        && completedAt.getDate() === now.getDate();
    });
    const revenue = todaysOrders.reduce((sum, order) => sum + Number(order.total || 0), 0);
    return isArabic
      ? `المبيعات المكتملة اليوم: ${formatMoney(revenue)} من ${formatNumber(todaysOrders.length)} طلب.`
      : `Completed sales today: ${formatMoney(revenue)} across ${formatNumber(todaysOrders.length)} orders.`;
  }

  return isArabic
    ? 'أقدر أجاوب حاليًا عن مبيعات اليوم، ربح الأصناف (عند تسجيل التكلفة)، المخزون، وتقرير الشهر. اسأل بصيغة مباشرة أو اختر سؤالًا مقترحًا.'
    : 'I can currently answer about today’s sales, product profit (when costs are recorded), inventory, and monthly reports. Ask directly or choose a suggested question.';
}

function askOwnerAi(question) {
  const answer = getOwnerAiAnswer(question);
  elements.ownerAiAnswer.textContent = answer;
  elements.ownerAiAnswer.hidden = false;
  elements.ownerAiAnswer.classList.toggle(
    'is-warning',
    /(غير متاح|لا أستطيع|غير مسجلة|unavailable|cannot|not recorded)/i.test(answer)
  );
}

function renderAccounting() {
  const completedOrders = orders.filter((order) => order.status === 'completed');
  const sales = completedOrders.reduce((sum, order) => sum + order.total, 0);
  const costs = completedOrders.reduce((sum, order) => sum + (order.costTotal
    ?? order.items.reduce((itemSum, item) => itemSum + Number(item.costPrice || 0) * item.quantity, 0)), 0);
  const expenseTotal = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  document.querySelector('#accounting-sales').textContent = formatMoney(sales);
  document.querySelector('#accounting-cost').textContent = formatMoney(costs);
  document.querySelector('#accounting-expenses').textContent = formatMoney(expenseTotal);
  document.querySelector('#accounting-profit').textContent = formatMoney(sales - costs - expenseTotal);
  elements.expenseList.innerHTML = expenses.length
    ? [...expenses].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt)).map((expense) => `
      <article class="expense-row">
        <span>${escapeHtml(expense.description)} · ${escapeHtml(expense.category)} · ${escapeHtml(expense.occurredAt)}</span>
        <strong>${formatMoney(expense.amount)}</strong>
        <button class="expense-delete danger" type="button" data-delete-expense="${escapeHtml(expense.id)}">حذف</button>
      </article>
    `).join('')
    : '<p class="empty-orders">لا توجد مصروفات مسجلة.</p>';
  applyLanguageToDom();
}

function renderDiscountTiers() {
  const sortedTiers = [...discountTiers].sort((a, b) =>
    a.salesUnit.localeCompare(b.salesUnit) || a.minimumQuantity - b.minimumQuantity
  );
  elements.discountTierList.innerHTML = sortedTiers.length
    ? sortedTiers.map((tier) => `
      <article class="expense-row">
        <span>${unitNames[tier.salesUnit]} · ${currentLanguage === 'ar' ? 'من' : 'from'} ${formatNumber(tier.minimumQuantity)}</span>
        <strong>${formatNumber(tier.discountPercent)}%</strong>
        <button class="expense-delete danger" type="button" data-delete-tier="${escapeHtml(tier.id)}">حذف</button>
      </article>
    `).join('')
    : '<p class="empty-orders">لم تُضف شرائح خصم بعد.</p>';
  applyLanguageToDom();
}

async function refreshCloudDiscountTiers(silent = false) {
  try {
    const tenant = await getTenantContext();
    const rows = await supabaseRequest('rest/v1/rpc/get_public_wholesale_tiers', {
      method: 'POST',
      body: { p_tenant_id: tenant.id },
    });
    discountTiers = rows.map((row) => ({
      id: row.id,
      salesUnit: row.sales_unit,
      minimumQuantity: Number(row.minimum_quantity),
      discountPercent: Number(row.discount_percent),
    }));
    renderDiscountTiers();
    return true;
  } catch (error) {
    console.error('تعذر تحميل شرائح الخصم من Supabase:', error);
    if (!silent) showToast(`تعذر تحميل شرائح الخصم: ${error.message}`);
    return false;
  }
}

async function saveDiscountTier(event) {
  event.preventDefault();
  const formData = new FormData(elements.discountForm);
  const salesUnit = formData.get('salesUnit');
  const minimumQuantity = Number(formData.get('minimumQuantity'));
  const discountPercent = Number(formData.get('discountPercent'));
  const requiresWholeUnits = salesUnit === 'bundle' || salesUnit === 'piece';
  if (!Number.isFinite(minimumQuantity) || minimumQuantity <= 0
    || (requiresWholeUnits && !Number.isInteger(minimumQuantity))
    || !Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent >= 100) {
    showToast('تحقق من الكمية ونسبة الخصم؛ الربطات والقطع أعداد صحيحة.');
    return;
  }
  const tier = {
    id: isCloudConfigured ? createUuid() : `tier-${Date.now().toString(36)}`,
    salesUnit,
    minimumQuantity,
    discountPercent,
  };
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      const tenant = await getTenantContext();
      await supabaseRequest('rest/v1/wholesale_discount_tiers', {
        method: 'POST',
        token,
        body: {
          id: tier.id,
          sales_unit: tier.salesUnit,
          minimum_quantity: tier.minimumQuantity,
          discount_percent: tier.discountPercent,
          active: true,
          tenant_id: tenant.id,
        },
      });
    } catch (error) {
      console.error('تعذر حفظ شريحة الخصم في Supabase:', error);
      showToast(`تعذر حفظ شريحة الخصم: ${error.message}`);
      return;
    }
  } else {
    const nextTiers = [...discountTiers, tier];
    if (!saveStored(STORAGE_KEYS.discountTiers, nextTiers)) return;
  }
  discountTiers = [...discountTiers, tier];
  elements.discountForm.reset();
  renderDiscountTiers();
  showToast('تمت إضافة شريحة الخصم.');
}

async function deleteDiscountTier(tierId) {
  const nextTiers = discountTiers.filter((tier) => tier.id !== tierId);
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      const tenant = await getTenantContext();
      await supabaseRequest(`rest/v1/wholesale_discount_tiers?id=eq.${encodeURIComponent(tierId)}&tenant_id=eq.${encodeURIComponent(tenant.id)}`, {
        method: 'DELETE',
        token,
      });
    } catch (error) {
      console.error('تعذر حذف شريحة الخصم من Supabase:', error);
      showToast(`تعذر حذف شريحة الخصم: ${error.message}`);
      return;
    }
  } else if (!saveStored(STORAGE_KEYS.discountTiers, nextTiers)) {
    return;
  }
  discountTiers = nextTiers;
  renderDiscountTiers();
  showToast('تم حذف شريحة الخصم.');
}

function updatePriceFields() {
  const units = elements.productUnits.value;
  const showKg = units === 'both' || units === 'all' || units === 'kg';
  const showBundle = units === 'both' || units === 'all' || units === 'bundle';
  const showPiece = units === 'all' || units === 'piece';
  const kgField = document.querySelector('#price-kg-field');
  const bundleField = document.querySelector('#price-bundle-field');
  const pieceField = document.querySelector('#price-piece-field');
  elements.productForm.elements.priceKg.required = showKg;
  elements.productForm.elements.priceBundle.required = showBundle;
  elements.productForm.elements.pricePiece.required = showPiece;
  kgField.hidden = !showKg;
  bundleField.hidden = !showBundle;
  pieceField.hidden = !showPiece;
}

function showProductImage(image) {
  draftProductImage = image || '';
  elements.imagePreview.innerHTML = draftProductImage
    ? `<img src="${escapeHtml(draftProductImage)}" alt="معاينة صورة المنتج" />`
    : '<span>معاينة صورة المنتج</span>';
  document.querySelector('#remove-product-image').hidden = !draftProductImage;
}

function openProductDialog(productId) {
  editingProductId = productId || null;
  elements.productForm.reset();
  elements.productDialog.querySelector('#product-dialog-title').textContent =
    editingProductId ? 'تعديل المنتج' : 'إضافة منتج';
  const product = products.find((entry) => entry.id === editingProductId);

  if (product) {
    elements.productForm.elements.name.value = product.name;
    elements.productForm.elements.category.value = product.category;
    elements.productForm.elements.description.value = product.description || '';
    const hasKg = product.prices.kg != null;
    const hasBundle = product.prices.bundle != null;
    const hasPiece = product.prices.piece != null;
    elements.productUnits.value = hasKg && hasBundle && hasPiece ? 'all'
      : hasKg && hasBundle ? 'both'
        : hasKg ? 'kg' : hasBundle ? 'bundle' : 'piece';
    elements.productForm.elements.priceKg.value = hasKg ? product.prices.kg : '';
    elements.productForm.elements.priceBundle.value = hasBundle ? product.prices.bundle : '';
    elements.productForm.elements.pricePiece.value = hasPiece ? product.prices.piece : '';
    elements.productForm.elements.wholesalePriceKg.value = product.wholesalePrices?.kg ?? '';
    elements.productForm.elements.wholesalePriceBundle.value = product.wholesalePrices?.bundle ?? '';
    elements.productForm.elements.wholesalePricePiece.value = product.wholesalePrices?.piece ?? '';
    elements.productForm.elements.costKg.value = product.costs?.kg ?? '';
    elements.productForm.elements.costBundle.value = product.costs?.bundle ?? '';
    elements.productForm.elements.costPiece.value = product.costs?.piece ?? '';
    elements.productForm.elements.stockKg.value = product.stock?.kg ?? 0;
    elements.productForm.elements.stockBundle.value = product.stock?.bundle ?? 0;
    elements.productForm.elements.stockPiece.value = product.stock?.piece ?? 0;
    showProductImage(product.image);
  } else {
    elements.productUnits.value = 'both';
    showProductImage('');
  }

  updatePriceFields();
  elements.productDialog.showModal();
  elements.productForm.elements.name.focus();
}

function loadProductImage(file) {
  if (!file) return Promise.resolve('');
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('اختار ملف صورة صالح.'));
  }
  if (file.size > 10 * 1024 * 1024) {
    return Promise.reject(new Error('حجم الصورة كبير. اختار صورة أقل من ١٠ ميجابايت.'));
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const maxDimension = 1000;
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('تعذر تجهيز الصورة في هذا المتصفح.'));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر فتح الصورة. جرّب ملف صورة آخر.'));
    };
    image.src = objectUrl;
  });
}

function updateCartPrices() {
  const nextCart = cart.reduce((items, item) => {
    const product = products.find((entry) => entry.id === item.productId);
    if (!product || product.prices[item.unit] == null) return items;
    items.push({ ...item, name: product.name, price: product.prices[item.unit] });
    return items;
  }, []);
  if (JSON.stringify(nextCart) === JSON.stringify(cart)) return true;
  if (!saveStored(STORAGE_KEYS.cart, nextCart)) return false;
  cart = nextCart;
  renderCart();
  return true;
}

async function uploadCloudProductImage(imageData, productId, token) {
  const tenant = await getTenantContext();
  const blob = await (await fetch(imageData)).blob();
  const objectName = `${tenant.id}/${productId}.jpg`;
  const encodedName = objectName.split('/').map(encodeURIComponent).join('/');
  const response = await fetch(`${supabaseUrl}/storage/v1/object/product-images/${encodedName}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
    },
    body: blob,
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`تعذر رفع صورة المنتج: ${message || response.statusText}`);
  }
  return `${supabaseUrl}/storage/v1/object/public/product-images/${encodedName}`;
}

async function saveCloudProduct(product, previous) {
  const token = await getAdminToken();
  const tenant = await getTenantContext();
  const imageUrl = product.image.startsWith('data:')
    ? await uploadCloudProductImage(product.image, product.id, token)
    : product.image || null;
  const payload = {
    tenant_id: tenant.id,
    name: product.name,
    category: product.category,
    description: product.description,
    image_url: imageUrl,
    price_per_kg: product.prices.kg ?? null,
    price_per_bundle: product.prices.bundle ?? null,
    price_per_piece: product.prices.piece ?? null,
    wholesale_price_per_kg: product.wholesalePrices.kg,
    wholesale_price_per_bundle: product.wholesalePrices.bundle,
    wholesale_price_per_piece: product.wholesalePrices.piece,
    cost_per_kg: product.costs.kg,
    cost_per_bundle: product.costs.bundle,
    cost_per_piece: product.costs.piece,
    active: true,
  };
  if (editingProductId) {
    const oldStock = previous.stock || { kg: 0, bundle: 0, piece: 0 };
    if (JSON.stringify(product.stock) !== JSON.stringify(oldStock)) {
      await supabaseRequest('rest/v1/rpc/set_product_stock', {
        method: 'POST',
        token,
        body: {
          p_product_id: product.id,
          p_expected_kg: oldStock.kg,
          p_expected_bundle: oldStock.bundle,
          p_expected_piece: oldStock.piece,
          p_stock_kg: product.stock.kg,
          p_stock_bundle: product.stock.bundle,
          p_stock_piece: product.stock.piece,
        },
      });
    }
    await supabaseRequest(`rest/v1/products?id=eq.${encodeURIComponent(product.id)}&tenant_id=eq.${encodeURIComponent(tenant.id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    });
  } else {
    await supabaseRequest('rest/v1/products', {
      method: 'POST',
      token,
      body: {
        id: product.id,
        ...payload,
        stock_kg: product.stock.kg,
        stock_bundle: product.stock.bundle,
        stock_piece: product.stock.piece,
      },
    });
  }
  return { ...product, image: imageUrl || '' };
}

async function saveProduct(event) {
  event.preventDefault();
  const formData = new FormData(elements.productForm);
  const units = formData.get('units');
  const prices = {};

  if (units === 'both' || units === 'all' || units === 'kg') prices.kg = Number(formData.get('priceKg'));
  if (units === 'both' || units === 'all' || units === 'bundle') prices.bundle = Number(formData.get('priceBundle'));
  if (units === 'all' || units === 'piece') prices.piece = Number(formData.get('pricePiece'));
  if (Object.values(prices).some((price) => !Number.isFinite(price) || price <= 0)) {
    showToast('اكتب سعرًا صحيحًا لكل وحدة بيع مختارة.');
    return;
  }

  const optionalPrice = (name) => {
    const rawValue = formData.get(name);
    if (rawValue === '') return null;
    const value = Number(rawValue);
    return Number.isFinite(value) && value > 0 ? value : NaN;
  };
  const optionalPrices = {
    wholesalePrices: {
      kg: optionalPrice('wholesalePriceKg'),
      bundle: optionalPrice('wholesalePriceBundle'),
      piece: optionalPrice('wholesalePricePiece'),
    },
    costs: {
      kg: optionalPrice('costKg'),
      bundle: optionalPrice('costBundle'),
      piece: optionalPrice('costPiece'),
    },
  };
  if ([...Object.values(optionalPrices.wholesalePrices), ...Object.values(optionalPrices.costs)]
    .some((value) => Number.isNaN(value))) {
    showToast('الأسعار الاختيارية يجب أن تكون أكبر من صفر أو تُترك فارغة.');
    return;
  }
  const stock = {
    kg: Number(formData.get('stockKg')),
    bundle: Number(formData.get('stockBundle')),
    piece: Number(formData.get('stockPiece')),
  };
  if (!Number.isFinite(stock.kg) || stock.kg < 0
    || !Number.isInteger(stock.bundle) || stock.bundle < 0
    || !Number.isInteger(stock.piece) || stock.piece < 0) {
    showToast('أدخل مخزونًا صحيحًا؛ الربطات والقطع أعداد صحيحة.');
    return;
  }

  const previous = products.find((product) => product.id === editingProductId);
  if (editingProductId && !previous) {
    showToast('المنتج غير موجود الآن. حدّث القائمة وحاول مرة أخرى.');
    return;
  }
  const product = {
    id: editingProductId || (isCloudConfigured ? createUuid() : `product-${Date.now().toString(36)}`),
    name: formData.get('name').trim(),
    category: formData.get('category').trim(),
    description: formData.get('description').trim(),
    image: draftProductImage,
    color: previous?.color || '#b5c7ac',
    background: previous?.background || '#edf2e8',
    prices,
    wholesalePrices: optionalPrices.wholesalePrices,
    costs: optionalPrices.costs,
    stock,
  };
  let savedProduct = product;
  if (isCloudConfigured) {
    try {
      savedProduct = await saveCloudProduct(product, previous);
    } catch (error) {
      console.error('تعذر حفظ المنتج في Supabase:', error);
      showToast(`تعذر حفظ المنتج: ${error.message}`);
      return;
    }
  } else {
    const nextProducts = editingProductId
      ? products.map((entry) => entry.id === editingProductId ? product : entry)
      : [...products, product];
    if (!saveStored(STORAGE_KEYS.products, nextProducts)) return;
    products = nextProducts;
  }

  if (isCloudConfigured) {
    products = editingProductId
      ? products.map((entry) => entry.id === editingProductId ? savedProduct : entry)
      : [savedProduct, ...products];
  }
  const cartUpdated = updateCartPrices();
  renderCategories();
  renderProducts();
  renderAdminProducts();
  renderInventory();
  elements.productDialog.close();
  if (!cartUpdated) return;
  showToast(editingProductId ? 'تم تحديث المنتج والسعر.' : 'تمت إضافة المنتج للمتجر.');
}

async function deleteProduct(productId) {
  const product = products.find((entry) => entry.id === productId);
  if (!product || !window.confirm(`هل تريد حذف "${product.name}" من المتجر؟`)) return;
  const nextProducts = products.filter((entry) => entry.id !== productId);
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      const tenant = await getTenantContext();
      await supabaseRequest(`rest/v1/products?id=eq.${encodeURIComponent(productId)}&tenant_id=eq.${encodeURIComponent(tenant.id)}`, {
        method: 'DELETE',
        token,
      });
    } catch (error) {
      console.error('تعذر حذف المنتج من Supabase:', error);
      showToast(`تعذر حذف المنتج: ${error.message}`);
      return;
    }
  } else {
    if (!saveStored(STORAGE_KEYS.products, nextProducts)) return;
    products = nextProducts;
  }
  if (isCloudConfigured) products = nextProducts;
  const cartUpdated = updateCartPrices();
  renderCategories();
  renderProducts();
  renderAdminProducts();
  renderInventory();
  if (!cartUpdated) return;
  showToast('تم حذف المنتج من المتجر.');
}

function getCartTotal() {
  return cart.reduce((total, item) => total + item.price * item.quantity, 0);
}

function calculateOrderPricing(isWholesale) {
  const items = cart.map((item) => {
    const product = products.find((entry) => entry.id === item.productId);
    const listPrice = isWholesale
      ? product?.wholesalePrices?.[item.unit] ?? item.price
      : item.price;
    const tier = isWholesale
      ? discountTiers
        .filter((entry) => entry.salesUnit === item.unit && entry.minimumQuantity <= item.quantity)
        .sort((first, second) => second.minimumQuantity - first.minimumQuantity)[0]
      : null;
    const discountPercent = tier?.discountPercent || 0;
    const price = Math.round(listPrice * (1 - discountPercent / 100) * 100) / 100;
    return {
      ...item,
      price,
      listPrice,
      discountPercent,
      costPrice: product?.costs?.[item.unit] || 0,
    };
  });
  return {
    items,
    total: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    discountTotal: items.reduce((sum, item) =>
      sum + (item.listPrice - item.price) * item.quantity, 0),
  };
}

function renderCart() {
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  elements.cartCount.textContent = formatNumber(itemCount);
  elements.cartTotal.textContent = formatMoney(getCartTotal());
  elements.checkoutTotal.textContent = formatMoney(getCartTotal());

  if (!cart.length) {
    elements.cartItems.innerHTML = '<p class="cart-empty">السلة لسه فاضية. اختار المنتجات اللي محتاجها.</p>';
    document.querySelector('#checkout-button').disabled = true;
    applyLanguageToDom();
    return;
  }

  document.querySelector('#checkout-button').disabled = false;
  elements.cartItems.innerHTML = cart.map((item) => `
    <article class="cart-line">
      <div>
        <h3>${escapeHtml(item.name)}</h3>
        <p>${formatMoney(item.price)} / ${unitNames[item.unit]}</p>
        <p class="product-price">${formatMoney(item.price * item.quantity)}</p>
      </div>
      <div class="quantity-control" aria-label="${currentLanguage === 'ar'
        ? `تعديل كمية ${escapeHtml(item.name)}`
        : `Change quantity for ${escapeHtml(englishText[item.name] || item.name)}`}">
        <button type="button" data-cart-change="-1" data-cart-key="${escapeHtml(item.key)}" aria-label="تقليل الكمية">−</button>
        <span>${formatNumber(item.quantity)}</span>
        <button type="button" data-cart-change="1" data-cart-key="${escapeHtml(item.key)}" aria-label="زيادة الكمية">+</button>
      </div>
    </article>
  `).join('');
  applyLanguageToDom();
}

function addProduct(productId) {
  const product = products.find((entry) => entry.id === productId);
  const unit = document.querySelector(`[data-unit-for="${productId}"]`).value;
  const quantityInput = document.querySelector(`[data-quantity-for="${productId}"]`);
  const quantity = Number(quantityInput.value);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000
    || ((unit === 'bundle' || unit === 'piece') && !Number.isInteger(quantity))) {
    showToast('اكتب كمية صحيحة؛ الربطات والقطع أعداد صحيحة بحد أقصى ١٠٠٠٠.');
    quantityInput.focus();
    return;
  }
  const key = `${productId}:${unit}`;
  const existing = cart.find((item) => item.key === key);
  if (existing && existing.quantity + quantity > 10000) {
    showToast('الحد الأقصى للكمية في الطلب ١٠٠٠٠.');
    return;
  }
  const nextCart = existing
    ? cart.map((item) => item.key === key ? { ...item, quantity: item.quantity + quantity } : item)
    : [...cart, {
      key,
      productId,
      name: product.name,
      unit,
      price: product.prices[unit],
      quantity,
    }];

  if (!saveStored(STORAGE_KEYS.cart, nextCart)) return;
  cart = nextCart;
  renderCart();
  showToast('اتضاف المنتج للسلة.');
}

function updateCartQuantity(key, change) {
  const nextCart = cart
    .map((item) => item.key === key ? { ...item, quantity: item.quantity + change } : item)
    .filter((item) => item.quantity > 0);
  if (!saveStored(STORAGE_KEYS.cart, nextCart)) return;
  cart = nextCart;
  renderCart();
}

function openCart() {
  elements.cartDrawer.classList.add('is-open');
  elements.cartDrawer.setAttribute('aria-hidden', 'false');
  elements.drawerBackdrop.classList.add('is-visible');
  document.querySelector('#close-cart').focus();
}

function closeCart() {
  elements.cartDrawer.classList.remove('is-open');
  elements.cartDrawer.setAttribute('aria-hidden', 'true');
  elements.drawerBackdrop.classList.remove('is-visible');
  document.querySelector('#open-cart').focus();
}

async function switchView(viewName) {
  if (isCloudConfigured && viewName !== 'store') {
    if (!adminSession?.refreshToken) {
      requestedViewAfterLogin = viewName;
      if (!elements.adminLoginDialog.open) elements.adminLoginDialog.showModal();
      showToast(viewName === 'driver'
        ? 'سجّل الدخول إلى حساب المندوب أولًا.'
        : 'سجّل الدخول إلى حساب الإدارة أولًا.');
      return;
    }
    try {
      await getAdminToken();
    } catch (error) {
      showToast(error.message);
      return;
    }
    const requiredRole = viewName === 'driver' ? 'courier' : null;
    if (requiredRole && tenantMembershipRole !== requiredRole) {
      showToast('واجهة المندوب متاحة لحسابات المندوبين فقط.');
      return;
    }
    if (viewName === 'admin' && tenantMembershipRole === 'courier') {
      showToast('حساب المندوب لا يملك صلاحية لوحة الإدارة.');
      return;
    }
  }

  const showStore = viewName === 'store';
  const showAdmin = viewName === 'admin';
  const showDriver = viewName === 'driver';
  document.querySelector('#store-view').hidden = !showStore;
  document.querySelector('#admin-view').hidden = !showAdmin;
  elements.driverView.hidden = !showDriver;
  document.querySelector('#store-view').classList.toggle('is-visible', showStore);
  document.querySelector('#admin-view').classList.toggle('is-visible', showAdmin);
  elements.driverView.classList.toggle('is-visible', showDriver);
  document.querySelectorAll('.nav-button').forEach((button) => {
    const isActive = button.dataset.view === viewName;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
  document.querySelector('#open-cart').hidden = !showStore;
  document.title = showDriver
    ? (currentLanguage === 'ar' ? 'EL ZOZE DRIVER | مساحة المندوب' : 'EL ZOZE DRIVER | Driver')
    : showAdmin
      ? (currentLanguage === 'ar' ? 'EL ZOZE ADMIN | لوحة الإدارة' : 'EL ZOZE ADMIN | Admin')
      : (currentLanguage === 'ar' ? 'EL ZOZE BAGS | متجر الأكياس' : 'EL ZOZE BAGS | Store');
  if (showAdmin) {
    if (isCloudConfigured) {
      if (!adminSession?.refreshToken) {
        if (!elements.adminLoginDialog.open) elements.adminLoginDialog.showModal();
      } else {
        refreshCloudOrders();
        refreshCloudProducts();
      }
    } else {
      renderOrders();
      renderAccounting();
    }
    renderAdminProducts();
  } else if (showDriver) {
    if (isCloudConfigured) refreshCloudOrders();
    renderDriverOrders();
  }
}

function getOrderActions(order) {
  if (order.status === 'pending') {
    return `
      <button class="order-action" data-order-action="accept" data-order-id="${order.id}">قبول وتجهيز</button>
      <button class="order-action danger" data-order-action="reject" data-order-id="${order.id}">رفض الطلب</button>
    `;
  }
  if (order.status === 'accepted') {
    return '<button class="order-action" data-order-action="deliver" data-order-id="' + order.id + '">خرج للتوصيل</button>';
  }
  if (order.status === 'delivering') {
    return '<button class="order-action" data-order-action="complete" data-order-id="' + order.id + '">تأكيد التسليم</button>';
  }
  return '';
}

function renderOrderCard(order) {
  const safeId = escapeHtml(order.id);
  const items = order.items.map((item) =>
    `${escapeHtml(item.name)} — ${formatNumber(item.quantity)} ${unitNames[item.unit] || 'وحدة'}`
  ).join('<br>');
  const payment = order.payment === 'wallet'
    ? 'محفظة إلكترونية (تحويل يدوي، غير مؤكد)'
    : 'الدفع عند الاستلام';
  const locale = currentLanguage === 'ar' ? 'ar-EG' : 'en-EG';
  const date = new Date(order.createdAt).toLocaleString(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const orderLabel = currentLanguage === 'ar' ? 'طلب' : 'Order';
  const wholesaleLabel = currentLanguage === 'ar' ? 'طلب جملة' : 'Wholesale';

  return `
    <article class="order-card">
      <div class="order-top">
        <div><span class="order-number">${order.isWholesale ? `${wholesaleLabel} · ` : ''}${orderLabel} ${safeId}</span><span class="order-date">${date}</span></div>
        <span class="order-status status-${escapeHtml(order.status)}">${statusNames[order.status] || 'حالة غير معروفة'}</span>
      </div>
      <div class="order-details">
        <span>العميل: <strong>${escapeHtml(order.customer.name)}</strong></span>
        <span>الموبايل: <strong dir="ltr">${escapeHtml(order.customer.phone)}</strong></span>
        <span>العنوان: <strong>${escapeHtml(order.customer.address)}</strong></span>
        <span>الدفع: <strong>${payment}</strong></span>
        <span class="order-items">المنتجات:<br>${items}</span>
      </div>
      <div class="order-bottom">
        <span class="order-total">${formatMoney(order.total)}</span>
        ${order.discountTotal > 0 ? `<span class="order-discount">${currentLanguage === 'ar' ? 'خصم' : 'Discount'}: ${formatMoney(order.discountTotal)}</span>` : ''}
        <div class="order-actions">${getOrderActions(order)}</div>
      </div>
    </article>
  `;
}

function renderOrders() {
  const statusFilter = elements.orderFilter.value;
  const sortedOrders = [...orders].sort((first, second) =>
    new Date(second.createdAt) - new Date(first.createdAt)
  );
  const visibleOrders = statusFilter === 'all'
    ? sortedOrders
    : sortedOrders.filter((order) => order.status === statusFilter);
  const newCount = orders.filter((order) => order.status === 'pending').length;
  const completedSales = orders
    .filter((order) => order.status !== 'rejected')
    .reduce((sum, order) => sum + order.total, 0);

  document.querySelector('#total-orders').textContent = formatNumber(orders.length);
  document.querySelector('#new-orders').textContent = formatNumber(newCount);
  document.querySelector('#total-sales').textContent = formatMoney(completedSales);
  elements.ordersList.innerHTML = visibleOrders.length
    ? visibleOrders.map(renderOrderCard).join('')
    : '<p class="empty-orders">مفيش طلبات هنا لسه. الطلبات الجديدة هتظهر في القائمة دي.</p>';
  applyLanguageToDom();
  renderAccounting();
  renderSmartInsights();
  renderDriverOrders();
}

function renderDriverOrders() {
  const activeOrders = orders
    .filter((order) => order.status === 'accepted' || order.status === 'delivering')
    .sort((first, second) => new Date(first.createdAt) - new Date(second.createdAt));
  const today = new Date();
  const deliveredToday = orders.filter((order) => {
    if (order.status !== 'completed') return false;
    const date = new Date(order.updatedAt || order.createdAt);
    return date.getFullYear() === today.getFullYear()
      && date.getMonth() === today.getMonth()
      && date.getDate() === today.getDate();
  }).length;
  document.querySelector('#driver-ready-count').textContent =
    formatNumber(activeOrders.filter((order) => order.status === 'accepted').length);
  document.querySelector('#driver-active-count').textContent =
    formatNumber(activeOrders.filter((order) => order.status === 'delivering').length);
  document.querySelector('#driver-delivered-count').textContent = formatNumber(deliveredToday);
  elements.driverOrders.innerHTML = activeOrders.length
    ? activeOrders.map((order) => {
      const items = order.items.map((item) =>
        `${escapeHtml(item.name)} — ${formatNumber(item.quantity)} ${unitNames[item.unit] || ''}`
      ).join('<br>');
      const phone = order.customer.phone.replace(/[^0-9+]/g, '');
      const orderLabel = currentLanguage === 'ar' ? 'طلب' : 'Order';
      const callLabel = currentLanguage === 'ar' ? 'اتصال بالعميل' : 'Call customer';
      const action = order.status === 'accepted'
        ? `<button class="driver-action" type="button" data-driver-action="pickup" data-order-id="${escapeHtml(order.id)}">استلمت الشحنة وبدأت التوصيل</button>`
        : `<button class="driver-action" type="button" data-driver-action="delivered" data-order-id="${escapeHtml(order.id)}">تأكيد التسليم</button>`;
      return `
        <article class="driver-order-card">
          <div class="driver-order-top">
            <div><span class="driver-order-number">${orderLabel} ${escapeHtml(order.id)}</span><span class="order-date">${new Date(order.createdAt).toLocaleString(currentLanguage === 'ar' ? 'ar-EG' : 'en-EG', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
            <span class="order-status status-${escapeHtml(order.status)}">${statusNames[order.status]}</span>
          </div>
          <div class="driver-customer">
            <strong>${escapeHtml(order.customer.name)}</strong>
            <a href="tel:${escapeHtml(phone)}" dir="ltr">${escapeHtml(order.customer.phone)} · ${callLabel}</a>
            <span>${escapeHtml(order.customer.address)}</span>
          </div>
          <div class="driver-order-items">${items}</div>
          <div class="driver-order-bottom">
            <strong>${formatMoney(order.total)}</strong>
            ${action}
          </div>
        </article>
      `;
    }).join('')
    : '<p class="empty-orders">لا توجد مهام توصيل حاليًا.</p>';
  applyLanguageToDom();
}

async function updateOrderStatus(orderId, status) {
  const nextOrders = orders.map((order) =>
    order.id === orderId ? { ...order, status, updatedAt: new Date().toISOString() } : order
  );
  if (isCloudConfigured) {
    try {
      const token = await getAdminToken();
      await supabaseRequest('rest/v1/rpc/update_order_status', {
        method: 'POST',
        token,
        body: {
          p_order_id: orderId,
          p_status: status,
        },
      });
      if (status === 'accepted') await refreshCloudProducts(true);
    } catch (error) {
      console.error('تعذر تحديث حالة الطلب في Supabase:', error);
      showToast(`تعذر تحديث الطلب: ${error.message}`);
      return;
    }
  } else {
    if (!saveStored(STORAGE_KEYS.orders, nextOrders)) return;
  }
  orders = nextOrders;
  renderOrders();
  showToast(`تم تحديث حالة الطلب إلى: ${statusNames[status]}.`);
}

async function submitOrder(event) {
  event.preventDefault();
  if (!cart.length) {
    showToast('أضف منتجات للسلة الأول.');
    return;
  }
  if (!updateCartPrices()) return;

  const formData = new FormData(elements.checkoutForm);
  const phone = formData.get('phone').trim();
  const phoneDigits = phone.replace(/[^0-9٠-٩]/g, '');
  if (phoneDigits.length < 8 || phoneDigits.length > 15) {
    showToast('اكتب رقم موبايل صحيح من ٨ إلى ١٥ رقم.');
    elements.checkoutForm.elements.phone.focus();
    return;
  }

  const isWholesale = formData.get('orderType') === 'wholesale';
  const pricing = calculateOrderPricing(isWholesale);
  const order = {
    id: isCloudConfigured ? createUuid() : Date.now().toString(36).toUpperCase(),
    createdAt: new Date().toISOString(),
    status: 'pending',
    payment: formData.get('payment'),
    isWholesale,
    customer: {
      name: formData.get('customerName').trim(),
      phone,
      address: formData.get('address').trim(),
    },
    items: pricing.items,
    total: pricing.total,
    discountTotal: pricing.discountTotal,
    costTotal: pricing.items.reduce((sum, item) => sum + item.costPrice * item.quantity, 0),
  };
  if (isCloudConfigured) {
    try {
      const tenant = await getTenantContext();
      await supabaseRequest('rest/v1/rpc/create_customer_order', {
        method: 'POST',
        body: {
          p_id: order.id,
          p_customer_name: order.customer.name,
          p_phone: order.customer.phone,
          p_address: order.customer.address,
          p_payment_method: order.payment,
          p_is_wholesale: order.isWholesale,
          p_tenant_id: tenant.id,
          p_items: order.items.map((item) => ({
            productId: item.productId,
            unit: item.unit,
            quantity: item.quantity,
          })),
        },
      });
    } catch (error) {
      console.error('تعذر إرسال الطلب إلى Supabase:', error);
      showToast(`تعذر إرسال الطلب: ${error.message}`);
      return;
    }
  } else {
    const nextOrders = [...orders, order];
    if (!saveStored(STORAGE_KEYS.orders, nextOrders)) return;
    orders = nextOrders;
  }

  cart = [];
  if (!saveStored(STORAGE_KEYS.cart, cart)) {
    showToast('تم تسجيل الطلب، لكن تعذر تفريغ السلة المحفوظة.');
  } else {
    showToast(isCloudConfigured
      ? `تم إرسال طلبك للإدارة للتأكيد. رقم الطلب: ${order.id}`
      : `تم تسجيل طلبك التجريبي رقم ${order.id}.`);
  }
  elements.checkoutDialog.close();
  elements.checkoutForm.reset();
  renderCart();
  if (!isCloudConfigured) renderOrders();
}

async function trackOrder(event) {
  event.preventDefault();
  elements.trackingResult.hidden = true;
  const formData = new FormData(elements.trackingForm);
  const orderId = formData.get('orderId').trim();
  const phone = formData.get('phone').trim();
  try {
    let order;
    if (isCloudConfigured) {
      const tenant = await getTenantContext();
      order = await supabaseRequest('rest/v1/rpc/track_customer_order', {
        method: 'POST',
        body: { p_order_id: orderId, p_phone: phone, p_tenant_id: tenant.id },
      });
    } else {
      order = orders.find((entry) =>
        entry.id.toLowerCase() === orderId.toLowerCase()
        && normalizePhone(entry.customer.phone) === normalizePhone(phone)
      );
      if (!order) throw new Error('لم يوجد طلب مطابق.');
    }
    const status = statusNames[order.status] || order.status;
    elements.trackingResult.textContent = currentLanguage === 'ar'
      ? `حالة الطلب: ${status} · الإجمالي: ${formatMoney(Number(order.total))}`
      : `Order status: ${status} · Total: ${formatMoney(Number(order.total))}`;
    elements.trackingResult.hidden = false;
  } catch (error) {
    console.error('تعذر تتبع الطلب:', error);
    const noMatch = error.message.includes('لم يوجد طلب مطابق')
      || error.message.includes('Order not found or phone number does not match');
    elements.trackingResult.textContent = noMatch
      ? (currentLanguage === 'ar' ? 'لا يوجد طلب مطابق؛ تأكد من رقم الطلب والموبايل.' : englishText['لا يوجد طلب مطابق؛ تأكد من رقم الطلب والموبايل.'])
      : (currentLanguage === 'ar' ? `تعذر تتبع الطلب: ${error.message}` : `Could not track order: ${error.message}`);
    elements.trackingResult.hidden = false;
  }
}

elements.categoryList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  activeCategory = button.dataset.category;
  renderCategories();
  renderProducts();
});

elements.productSearch.addEventListener('input', renderProducts);
elements.productUnits.addEventListener('change', updatePriceFields);
elements.productGrid.addEventListener('change', (event) => {
  const select = event.target.closest('[data-unit-for]');
  if (!select) return;
  const product = products.find((entry) => entry.id === select.dataset.unitFor);
  const quantityInput = document.querySelector(`[data-quantity-for="${product.id}"]`);
  const wholeUnit = select.value === 'bundle' || select.value === 'piece';
  quantityInput.step = wholeUnit ? '1' : '0.001';
  quantityInput.min = wholeUnit ? '1' : '0.001';
  if (wholeUnit && !Number.isInteger(Number(quantityInput.value))) {
    quantityInput.value = String(Math.max(1, Math.ceil(Number(quantityInput.value))));
  }
  document.querySelector(`[data-price-for="${product.id}"]`).innerHTML =
    `${formatMoney(product.prices[select.value])} <small>/ ${unitNames[select.value]}</small>`;
});

elements.productGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add-product]');
  if (button) addProduct(button.dataset.addProduct);
});

elements.cartItems.addEventListener('click', (event) => {
  const button = event.target.closest('[data-cart-change]');
  if (button) updateCartQuantity(button.dataset.cartKey, Number(button.dataset.cartChange));
});

document.querySelectorAll('.nav-button').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view));
});
elements.languageToggle.addEventListener('click', () => {
  setLanguage(currentLanguage === 'ar' ? 'en' : 'ar');
});

document.querySelectorAll('.admin-tab').forEach((button) => {
  button.addEventListener('click', () => {
    const activePanel = button.dataset.adminPanel;
    document.querySelectorAll('.admin-panel').forEach((panel) => {
      panel.hidden = panel.id !== `admin-${activePanel}-panel`;
    });
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      const active = tab === button;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    if (activePanel === 'inventory') renderInventory();
    if (activePanel === 'accounting') {
      if (isCloudConfigured) refreshCloudExpenses();
      renderAccounting();
    }
    if (activePanel === 'discounts') renderDiscountTiers();
    if (activePanel === 'insights') renderSmartInsights();
  });
});

document.querySelector('#add-product').addEventListener('click', () => openProductDialog());
elements.adminAuthButton.addEventListener('click', () => {
  if (!isCloudConfigured) return;
  if (adminSession?.refreshToken) {
    clearAdminSession();
    orders = [];
    expenses = [];
    renderOrders();
    showToast('تم تسجيل الخروج.');
    if (!document.querySelector('#admin-view').hidden || !elements.driverView.hidden) switchView('store');
    return;
  }
  elements.adminLoginDialog.showModal();
});
elements.adminLoginForm.addEventListener('submit', signInAdmin);
elements.adminLoginDialog.addEventListener('close', () => {
  if (isCloudConfigured && !adminSession?.refreshToken
    && !document.querySelector('#admin-view').hidden) {
    switchView('store');
  }
});
document.querySelector('#close-admin-login').addEventListener('click', () => {
  elements.adminLoginDialog.close();
});
elements.adminProductGrid.addEventListener('click', (event) => {
  const editButton = event.target.closest('[data-edit-product]');
  const deleteButton = event.target.closest('[data-delete-product]');
  if (editButton) openProductDialog(editButton.dataset.editProduct);
  if (deleteButton) deleteProduct(deleteButton.dataset.deleteProduct);
});
elements.productImage.addEventListener('change', async () => {
  const [file] = elements.productImage.files;
  if (!file) return;
  try {
    showProductImage(await loadProductImage(file));
  } catch (error) {
    elements.productImage.value = '';
    showToast(error.message);
  }
});
document.querySelector('#remove-product-image').addEventListener('click', () => {
  elements.productImage.value = '';
  showProductImage('');
});
document.querySelector('#close-product-dialog').addEventListener('click', () => elements.productDialog.close());
elements.productForm.addEventListener('submit', saveProduct);

document.querySelector('#open-cart').addEventListener('click', openCart);
document.querySelector('#close-cart').addEventListener('click', closeCart);
elements.drawerBackdrop.addEventListener('click', closeCart);
document.querySelector('#checkout-button').addEventListener('click', () => {
  if (!cart.length) return;
  if (!updateCartPrices()) return;
  const isWholesale = elements.checkoutForm.elements.orderType.value === 'wholesale';
  elements.checkoutTotal.textContent = formatMoney(calculateOrderPricing(isWholesale).total);
  elements.checkoutDialog.showModal();
});
document.querySelector('#close-checkout').addEventListener('click', () => elements.checkoutDialog.close());
elements.checkoutForm.addEventListener('submit', submitOrder);
document.querySelector('#open-tracking').addEventListener('click', () => {
  elements.trackingResult.hidden = true;
  elements.trackingForm.reset();
  elements.trackingDialog.showModal();
});
document.querySelector('#close-tracking').addEventListener('click', () => elements.trackingDialog.close());
elements.trackingForm.addEventListener('submit', trackOrder);
elements.orderFilter.addEventListener('change', renderOrders);
elements.expenseForm.addEventListener('submit', saveExpense);
elements.expenseForm.elements.occurredAt.value = getLocalDateInputValue();
elements.expenseList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-delete-expense]');
  if (button) deleteExpense(button.dataset.deleteExpense);
});
elements.discountForm.addEventListener('submit', saveDiscountTier);
elements.discountTierList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-delete-tier]');
  if (button) deleteDiscountTier(button.dataset.deleteTier);
});
document.querySelector('#refresh-insights').addEventListener('click', () => {
  renderSmartInsights();
  showToast(currentLanguage === 'ar' ? 'تم تحديث التحليل.' : 'Insights refreshed.');
});
elements.ownerAiForm.addEventListener('submit', (event) => {
  event.preventDefault();
  askOwnerAi(elements.ownerAiQuestion.value.trim());
});
document.querySelectorAll('[data-owner-prompt]').forEach((button) => {
  button.addEventListener('click', () => {
    elements.ownerAiQuestion.value = button.dataset.ownerPrompt;
    askOwnerAi(button.dataset.ownerPrompt);
  });
});
elements.checkoutForm.addEventListener('change', (event) => {
  if (event.target.name === 'orderType') {
    elements.checkoutTotal.textContent = formatMoney(calculateOrderPricing(
      event.target.value === 'wholesale'
    ).total);
  }
});
document.querySelector('#refresh-orders').addEventListener('click', async () => {
  if (isCloudConfigured) {
    await refreshCloudProducts();
    await refreshCloudDiscountTiers(true);
    if (adminSession?.refreshToken) {
      await refreshCloudOrders();
      await refreshCloudExpenses(true);
    } else {
      elements.adminLoginDialog.showModal();
    }
    return;
  }
  orders = loadStored(STORAGE_KEYS.orders, []);
  products = loadStored(STORAGE_KEYS.products, defaultProducts);
  expenses = loadStored(STORAGE_KEYS.expenses, []);
  discountTiers = loadStored(STORAGE_KEYS.discountTiers, []);
  renderCategories();
  renderProducts();
  renderAdminProducts();
  renderInventory();
  renderOrders();
  renderAccounting();
  renderDiscountTiers();
  renderSmartInsights();
  showToast('تم تحديث المنتجات والطلبات المحفوظة على هذا الجهاز.');
});
elements.ordersList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-order-action]');
  if (!button) return;
  const actions = {
    accept: 'accepted',
    deliver: 'delivering',
    complete: 'completed',
    reject: 'rejected',
  };
  updateOrderStatus(button.dataset.orderId, actions[button.dataset.orderAction]);
});
document.querySelector('#refresh-driver').addEventListener('click', async () => {
  if (isCloudConfigured) await refreshCloudOrders();
  else {
    orders = loadStored(STORAGE_KEYS.orders, []);
    renderOrders();
  }
  showToast(currentLanguage === 'ar' ? 'تم تحديث مهام التوصيل.' : 'Delivery tasks refreshed.');
});
elements.driverOrders.addEventListener('click', (event) => {
  const button = event.target.closest('[data-driver-action]');
  if (!button) return;
  const nextStatus = button.dataset.driverAction === 'pickup' ? 'delivering' : 'completed';
  updateOrderStatus(button.dataset.orderId, nextStatus);
});
window.addEventListener('storage', (event) => {
  if (isCloudConfigured) return;
  if (event.key === STORAGE_KEYS.orders) {
    orders = loadStored(STORAGE_KEYS.orders, []);
    renderOrders();
  }
  if (event.key === STORAGE_KEYS.products) {
    products = loadStored(STORAGE_KEYS.products, defaultProducts);
    updateCartPrices();
    renderCategories();
    renderProducts();
    renderAdminProducts();
    renderInventory();
  }
  if (event.key === STORAGE_KEYS.expenses) {
    expenses = loadStored(STORAGE_KEYS.expenses, []);
    renderAccounting();
  }
  if (event.key === STORAGE_KEYS.discountTiers) {
    discountTiers = loadStored(STORAGE_KEYS.discountTiers, []);
    renderDiscountTiers();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && elements.cartDrawer.classList.contains('is-open')) closeCart();
});

renderCategories();
renderProducts();
renderCart();
renderOrders();
renderAdminProducts();
renderInventory();
renderAccounting();
renderDiscountTiers();
setLanguage(currentLanguage);
updateAdminAuthButton();

if (hasPartialCloudConfig) {
  setConnectionNotice('إعداد Supabase غير مكتمل؛ أدخل رابط المشروع والمفتاح العام في config.js.');
} else if (!isCloudConfigured) {
  setConnectionNotice('النسخة المحلية: لا يوجد ربط مشترك حتى الآن.');
} else {
  setConnectionNotice('جاري الاتصال بقاعدة البيانات المشتركة...');
  refreshCloudProducts();
  refreshCloudDiscountTiers(true);
  refreshTimer = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    refreshCloudProducts(true);
    refreshCloudDiscountTiers(true);
    if (adminSession?.refreshToken
      && (!document.querySelector('#admin-view').hidden || !elements.driverView.hidden)) {
      refreshCloudOrders(true);
      if (!elements.driverView.hidden && !['owner', 'admin', 'manager'].includes(tenantMembershipRole)) return;
      if (!document.querySelector('#admin-view').hidden
        && !document.querySelector('#admin-accounting-panel').hidden) refreshCloudExpenses(true);
    }
  }, 30000);
}