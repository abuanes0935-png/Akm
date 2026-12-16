import type { Language, PageId } from '../types/shop';

export interface TranslationDictionary {
  appName: string;
  demoBannerTitle: string;
  demoBannerBody: string;
  demoRecordBadge: string;
  allBranches: string;
  searchPlaceholder: string;
  signOut: string;
  resetDemoData: string;
  languageLabel: string;
  navGroups: {
    overview: string;
    catalog: string;
    operations: string;
    customersFinance: string;
    workspace: string;
    administration: string;
  };
  pages: Record<PageId, string>;
  dashboard: {
    subtitle: string;
    totalProducts: string;
    todaysSales: string;
    todaysProfit: string;
    inventoryValue: string;
    lowStockAlerts: string;
    outstandingDebts: string;
    recentTransactions: string;
    salesChartTitle: string;
    salesChartSubtitle: string;
    calculatedFromDemo: string;
    noLowStock: string;
    unitsRemaining: string;
    threshold: string;
    viewAll: string;
    quickPosAction: string;
    registerProductAction: string;
  };
  products: {
    title: string;
    subtitle: string;
    addProduct: string;
    searchLabel: string;
    allCategories: string;
    allBrands: string;
    smartphonesOnly: string;
    accessoriesOnly: string;
    productName: string;
    sku: string;
    brand: string;
    category: string;
    model: string;
    color: string;
    ram: string;
    storage: string;
    purchasePrice: string;
    sellingPrice: string;
    barcode: string;
    imageUrl: string;
    trackingMode: string;
    imeiTracked: string;
    quantityTracked: string;
    dualSimSupport: string;
    initialQuantity: string;
    lowStockThreshold: string;
    stock: string;
    margin: string;
    saveProduct: string;
    cancel: string;
    noProductsFound: string;
    demoSaveNotice: string;
    quantityLabel: string;
    imeiUnitsCountHint: string;
    quantityStockHint: string;
    addNewInline: string;
    useExistingInline: string;
    newBrandPlaceholder: string;
    newCategoryPlaceholder: string;
    newBranchPlaceholder: string;
    unitLabel: string;
    editProduct: string;
  };
  imei: {
    title: string;
    subtitle: string;
    registerImei: string;
    selectSmartphone: string;
    imei1Label: string;
    imei2Label: string;
    conditionLabel: string;
    costPriceLabel: string;
    notesLabel: string;
    duplicateError: string;
    invalidFormatError: string;
    sameSimError: string;
    searchImeiPlaceholder: string;
    statusInStock: string;
    statusSold: string;
    statusReserved: string;
    statusWarranty: string;
  };
  pos: {
    title: string;
    subtitle: string;
    cartTitle: string;
    emptyCart: string;
    selectImeiPrompt: string;
    customerSelect: string;
    walkInCustomer: string;
    paymentMethod: string;
    discount: string;
    subtotal: string;
    total: string;
    paidAmount: string;
    completeSale: string;
    saleCompleted: string;
    addToCart: string;
    outOfStock: string;
  };
  common: {
    add: string;
    save: string;
    cancel: string;
    edit: string;
    delete: string;
    confirmDeleteTitle: string;
    confirmDeleteMessage: string;
    search: string;
    filter: string;
    status: string;
    actions: string;
    date: string;
    amount: string;
    branch: string;
    noRecords: string;
    totalCount: string;
    demoOnlyWarning: string;
  };
  login: {
    heading: string;
    subheading: string;
    emailLabel: string;
    passwordLabel: string;
    branchLabel: string;
    signInButton: string;
    googleSignInButton: string;
    previewDemoButton: string;
    demoRoleHint: string;
    phase1Notice: string;
  };
  invite: {
    copyLink: string;
    copied: string;
    modalTitle: string;
    modalDesc: string;
    linkLabel: string;
    expectedEmailLabel: string;
    loginBanner: string;
    joinedSuccess: string;
    emailMismatch: string;
    inviteInvalid: string;
    close: string;
  };
  ai: {
    buttonLabel: string;
    title: string;
    subtitle: string;
    placeholder: string;
    send: string;
    thinking: string;
    clear: string;
    welcome: string;
    errorFallback: string;
    quickPrompts: string[];
  };
}

export const translations: Record<Language, TranslationDictionary> = {
  en: {
    appName: 'ab mobil.com',
    demoBannerTitle: 'Temporary Local Demo Session',
    demoBannerBody:
      'You are previewing local sample data in browser memory. Sign in with Google to save real shop records to your cloud database.',
    demoRecordBadge: 'Demo Data',
    allBranches: 'All Branches',
    searchPlaceholder: 'Search products, SKU, IMEI, customers...',
    signOut: 'Sign Out',
    resetDemoData: 'Reset Demo Session',
    languageLabel: 'Language',
    navGroups: {
      overview: 'Overview',
      catalog: 'Catalog & Stock',
      operations: 'Sales & Purchasing',
      customersFinance: 'Customers & Finance',
      workspace: 'Calendar & Chat',
      administration: 'System & Access',
    },
    pages: {
      login: 'Sign In',
      dashboard: 'Dashboard',
      products: 'Products',
      categories: 'Categories',
      brands: 'Brands',
      inventory: 'Inventory',
      imei: 'IMEI Management',
      purchases: 'Purchases',
      pos: 'POS / Sales',
      customers: 'Customers',
      credit: 'Credit Management',
      suppliers: 'Suppliers',
      warranty: 'Warranty',
      expenses: 'Expenses',
      finance: 'Finance',
      reports: 'Reports',
      calendar: 'Google Calendar',
      chat: 'Google Chat',
      users: 'Users & Permissions',
      settings: 'Settings',
    },
    dashboard: {
      subtitle: 'Live business overview computed from your active store records',
      totalProducts: 'Total Products',
      todaysSales: "Today's Sales",
      todaysProfit: "Today's Profit",
      inventoryValue: 'Inventory Value',
      lowStockAlerts: 'Low Stock Alerts',
      outstandingDebts: 'Outstanding Customer Debts',
      recentTransactions: 'Recent Transactions',
      salesChartTitle: '7-Day Sales & Gross Profit',
      salesChartSubtitle: 'Aggregated directly from your sales ledger',
      calculatedFromDemo: 'Computed from active records',
      noLowStock: 'All tracked items are above threshold.',
      unitsRemaining: 'units left',
      threshold: 'Min',
      viewAll: 'View all',
      quickPosAction: 'Open POS',
      registerProductAction: 'Register Product',
    },
    products: {
      title: 'Product Catalog',
      subtitle: 'Register smartphones (IMEI-tracked) and accessories (quantity-tracked)',
      addProduct: 'Register Product',
      searchLabel: 'Search by name, SKU, model, or barcode...',
      allCategories: 'All Categories',
      allBrands: 'All Brands',
      smartphonesOnly: 'Smartphones (IMEI)',
      accessoriesOnly: 'Accessories (Qty)',
      productName: 'Product Name',
      sku: 'SKU',
      brand: 'Brand',
      category: 'Category',
      model: 'Model',
      color: 'Color',
      ram: 'RAM',
      storage: 'Storage',
      purchasePrice: 'Purchase Price (ETB)',
      sellingPrice: 'Selling Price (ETB)',
      barcode: 'Barcode',
      imageUrl: 'Product Image',
      trackingMode: 'Tracking Mode',
      imeiTracked: 'Individual IMEI Tracking',
      quantityTracked: 'Quantity-Based Stock',
      dualSimSupport: 'Dual-SIM IMEI Support',
      initialQuantity: 'Initial Stock Quantity',
      lowStockThreshold: 'Low Stock Alert Threshold',
      stock: 'Stock',
      margin: 'Margin',
      saveProduct: 'Save Product',
      cancel: 'Cancel',
      noProductsFound: 'No matching products in the current catalog.',
      demoSaveNotice: 'Product saved.',
      quantityLabel: 'Quantity',
      imeiUnitsCountHint:
        "Leave 0 to register the model first, or enter a quantity (1–20) to attach each phone's 15-digit IMEI below.",
      quantityStockHint: 'Quantity is tracked directly in stock without IMEIs.',
      addNewInline: '+ New',
      useExistingInline: 'Select list',
      newBrandPlaceholder: 'Type brand name (e.g. Samsung)',
      newCategoryPlaceholder: 'Type category (e.g. Smartphones)',
      newBranchPlaceholder: 'Type branch name (e.g. Main Storefront)',
      unitLabel: 'Unit',
      editProduct: 'Edit Product',
    },
    imei: {
      title: 'IMEI Management',
      subtitle: 'Individual unit tracking, dual-SIM pairing, and duplicate IMEI prevention',
      registerImei: 'Register IMEI Unit',
      selectSmartphone: 'Smartphone Model',
      imei1Label: 'Primary IMEI (15 digits)',
      imei2Label: 'Secondary IMEI / SIM 2 (Optional 15 digits)',
      conditionLabel: 'Device Condition',
      costPriceLabel: 'Unit Cost (ETB)',
      notesLabel: 'Intake Notes',
      duplicateError: 'Duplicate IMEI detected. This IMEI number already exists in the system.',
      invalidFormatError: 'IMEI must be exactly 15 numeric digits.',
      sameSimError: 'IMEI 1 and IMEI 2 cannot be identical.',
      searchImeiPlaceholder: 'Search by IMEI 1, IMEI 2, model, or SKU...',
      statusInStock: 'In Stock',
      statusSold: 'Sold',
      statusReserved: 'Reserved',
      statusWarranty: 'Warranty Return',
    },
    pos: {
      title: 'Point of Sale (POS)',
      subtitle: 'Sell IMEI-tracked devices and quantity accessories with instant stock updates',
      cartTitle: 'Current Receipt',
      emptyCart: 'Select a smartphone IMEI or accessory to start a sale.',
      selectImeiPrompt: 'Select IMEI Unit',
      customerSelect: 'Customer',
      walkInCustomer: 'Walk-in Customer',
      paymentMethod: 'Payment Method',
      discount: 'Discount (ETB)',
      subtotal: 'Subtotal',
      total: 'Net Total',
      paidAmount: 'Amount Paid Now (ETB)',
      completeSale: 'Complete Sale',
      saleCompleted: 'Sale recorded. Inventory and customer balance updated.',
      addToCart: 'Add',
      outOfStock: 'Out of Stock',
    },
    common: {
      add: 'Add',
      save: 'Save',
      cancel: 'Cancel',
      edit: 'Edit',
      delete: 'Delete',
      confirmDeleteTitle: 'Confirm Delete',
      confirmDeleteMessage: 'Are you sure you want to permanently remove this record?',
      search: 'Search',
      filter: 'Filter',
      status: 'Status',
      actions: 'Actions',
      date: 'Date',
      amount: 'Amount',
      branch: 'Branch',
      noRecords: 'No records match your filters.',
      totalCount: 'records',
      demoOnlyWarning: 'Local Demo Preview — Sign in with Google for persistent cloud storage',
    },
    login: {
      heading: 'Sign in to ab mobil.com',
      subheading: 'Smartphones, Dual-SIM IMEI inventory, POS, and customer credit management.',
      emailLabel: 'Work Email',
      passwordLabel: 'Password',
      branchLabel: 'Active Branch',
      signInButton: 'Enter Local Demo Preview',
      googleSignInButton: 'Sign in with Google',
      previewDemoButton: 'Preview Local Demo (Not Saved)',
      demoRoleHint: 'Or preview locally with a temporary demo profile:',
      phase1Notice:
        'Google Sign-In connects your shop to private persistent cloud storage. Local demo preview does not persist across reloads.',
    },
    invite: {
      copyLink: 'Copy Invite Link',
      copied: 'Copied',
      modalTitle: 'Staff Invite Link Ready',
      modalDesc:
        'Send this join link to your staff member. They need to open it and sign in with Google using this exact email:',
      linkLabel: 'Staff Registration Link',
      expectedEmailLabel: 'Assigned Google Email',
      loginBanner:
        'Staff invitation link detected. Sign in with Google using your invited email to join the shop.',
      joinedSuccess: 'You joined the shop workspace:',
      emailMismatch: 'This invite link is assigned to a different email:',
      inviteInvalid: 'This invite link is invalid, suspended, or no longer active.',
      close: 'Done',
    },
    ai: {
      buttonLabel: 'AI Assistant',
      title: 'Shop AI Assistant',
      subtitle: 'Live answers from your store sales, stock, IMEIs & credit',
      placeholder: 'Ask in English or Amharic...',
      send: 'Send',
      thinking: 'Analyzing store records...',
      clear: 'Clear',
      welcome:
        'Hello! Ask me about today’s sales, net profit, low-stock items, IMEI inventory, or customer credit balances.',
      errorFallback: 'Could not reach the AI assistant right now.',
      quickPrompts: [
        'List out-of-stock & remaining stock by phone name, charger, powerbank, screen, flash & battery',
        "Summarize today's sales & profit",
        'Total customer credit owed',
      ],
    },
  },
  am: {
    appName: 'ab mobil.com',
    demoBannerTitle: 'ጊዜያዊ የአሳሽ ሙከራ',
    demoBannerBody:
      'ጊዜያዊ የሙከራ መረጃ እያዩ ነው። መረጃዎን በቋሚነት ለማስቀመጥ በ Google ይግቡ።',
    demoRecordBadge: 'የሙከራ መረጃ',
    allBranches: 'ሁሉም ቅርንጫፎች',
    searchPlaceholder: 'ምርት፣ SKU፣ IMEI፣ ደንበኛ ይፈልጉ...',
    signOut: 'ውጣ',
    resetDemoData: 'የሙከራ መረጃ ዳግም አስጀምር',
    languageLabel: 'ቋንቋ',
    navGroups: {
      overview: 'አጠቃላይ እይታ',
      catalog: 'ምርቶች እና ክምችት',
      operations: 'ሽያጭ እና ግዥ',
      customersFinance: 'ደንበኞች እና ፋይናንስ',
      workspace: 'ካሌንደር እና ቻት',
      administration: 'ስርዓት እና ፍቃዶች',
    },
    pages: {
      login: 'መግቢያ',
      dashboard: 'ዳሽቦርድ',
      products: 'ምርቶች',
      categories: 'ምድቦች',
      brands: 'ብራንዶች',
      inventory: 'ክምችት',
      imei: 'IMEI አስተዳደር',
      purchases: 'ግዥዎች',
      pos: 'የሽያጭ መስኮት (POS)',
      customers: 'ደንበኞች',
      credit: 'የብድር አስተዳደር',
      suppliers: 'አቅራቢዎች',
      warranty: 'ዋስትና',
      expenses: 'ወጪዎች',
      finance: 'ፋይናንስ',
      reports: 'ሪፖርቶች',
      calendar: 'Google ካሌንደር',
      chat: 'Google ቻት',
      users: 'ተጠቃሚዎች እና ፍቃዶች',
      settings: 'ቅንብሮች',
    },
    dashboard: {
      subtitle: 'ካለው የሱቅ መዝገብ በቀጥታ የተሰሉ አሃዞች',
      totalProducts: 'ጠቅላላ ምርቶች',
      todaysSales: 'የዛሬ ሽያጭ',
      todaysProfit: 'የዛሬ ትርፍ',
      inventoryValue: 'የክምችት ዋጋ',
      lowStockAlerts: 'ዝቅተኛ ክምችት ማስጠንቀቂያ',
      outstandingDebts: 'ያልተከፈሉ የደንበኛ ዕዳዎች',
      recentTransactions: 'የቅርብ ጊዜ ግብይቶች',
      salesChartTitle: 'የ7 ቀን ሽያጭ እና ጠቅላላ ትርፍ',
      salesChartSubtitle: 'ከአሁኑ የሽያጭ መዝገብ በቀጥታ የተጠናቀረ',
      calculatedFromDemo: 'ከአሁኑ መዝገብ የተሰላ',
      noLowStock: 'ሁሉም ምርቶች ከዝቅተኛ ገደብ በላይ ናቸው።',
      unitsRemaining: 'ፍሬ ቀርቷል',
      threshold: 'ዝቅተኛ ገደብ',
      viewAll: 'ሁሉንም ይመልከቱ',
      quickPosAction: 'POS ክፈት',
      registerProductAction: 'ምርት መዝግብ',
    },
    products: {
      title: 'የምርቶች ዝርዝር',
      subtitle: 'ስማርትፎኖችን (በ IMEI) እና ተጨማሪ ዕቃዎችን (በብዛት) ይመዝግቡ',
      addProduct: 'አዲስ ምርት መዝግብ',
      searchLabel: 'በስም፣ SKU፣ ሞዴል ወይም ባርኮድ ይፈልጉ...',
      allCategories: 'ሁሉም ምድቦች',
      allBrands: 'ሁሉም ብራንዶች',
      smartphonesOnly: 'ስማርትፎኖች (IMEI)',
      accessoriesOnly: 'ተጨማሪ ዕቃዎች (ብዛት)',
      productName: 'የምርት ስም',
      sku: 'SKU መለያ',
      brand: 'ብራንድ',
      category: 'ምድብ',
      model: 'ሞዴል',
      color: 'ቀለም',
      ram: 'RAM',
      storage: 'ማከማቻ (Storage)',
      purchasePrice: 'የግዥ ዋጋ (ብር)',
      sellingPrice: 'የሽያጭ ዋጋ (ብር)',
      barcode: 'ባርኮድ',
      imageUrl: 'የምርት ምስል',
      trackingMode: 'የክምችት መከታተያ ዘዴ',
      imeiTracked: 'የግል IMEI መከታተያ',
      quantityTracked: 'በብዛት የሚቆጠር ክምችት',
      dualSimSupport: 'ባለሁለት ሲም IMEI ድጋፍ',
      initialQuantity: 'መነሻ ብዛት',
      lowStockThreshold: 'ዝቅተኛ ክምችት ማስጠንቀቂያ',
      stock: 'ክምችት',
      margin: 'ትርፍ',
      saveProduct: 'ምርቱን አስቀምጥ',
      cancel: 'ሰርዝ',
      noProductsFound: 'በዚህ ፍለጋ ምንም ምርት አልተገኘም።',
      demoSaveNotice: 'ምርቱ ተመዝግቧል።',
      quantityLabel: 'ብዛት',
      imeiUnitsCountHint:
        'ሞዴሉን ብቻ ለመመዝገብ 0 ይተዉ፤ ወይም ብዛት (1–20) አስገብተው የእያንዳንዱን ስልክ 15-አሃዝ IMEI ከታች ይመዝግቡ።',
      quantityStockHint: 'የተጨማሪ ዕቃ ብዛት ያለ IMEI በቀጥታ በክምችት ውስጥ ይቆጠራል።',
      addNewInline: '+ አዲስ',
      useExistingInline: 'ከዝርዝር ምረጥ',
      newBrandPlaceholder: 'የብራንድ ስም ይጻፉ (ምሳሌ፦ Samsung)',
      newCategoryPlaceholder: 'የምድብ ስም ይጻፉ (ምሳሌ፦ ስማርትፎኖች)',
      newBranchPlaceholder: 'የቅርንጫፍ ስም ይጻፉ (ምሳሌ፦ ዋና ሱቅ)',
      unitLabel: 'ፍሬ',
      editProduct: 'ምርት አስተካክል',
    },
    imei: {
      title: 'የ IMEI አስተዳደር',
      subtitle: 'የእያንዳንዱን ስልክ IMEI፣ ባለሁለት ሲም እና የተደጋገመ IMEI መከላከያ',
      registerImei: 'አዲስ IMEI መዝግብ',
      selectSmartphone: 'የስማርትፎን ሞዴል',
      imei1Label: 'ዋና IMEI (15 አሃዝ)',
      imei2Label: 'ሁለተኛ IMEI / ሲም 2 (አማራጭ 15 አሃዝ)',
      conditionLabel: 'የስልኩ ሁኔታ',
      costPriceLabel: 'የግዥ ዋጋ (ብር)',
      notesLabel: 'ማስታወሻ',
      duplicateError: 'ተደጋጋሚ IMEI ተገኝቷል። ይህ የ IMEI ቁጥር አስቀድሞ ተመዝግቧል።',
      invalidFormatError: 'IMEI በትክክል 15 ቁጥሮች መሆን አለበት።',
      sameSimError: 'IMEI 1 እና IMEI 2 አንድ አይነት መሆን አይችሉም።',
      searchImeiPlaceholder: 'በ IMEI 1፣ IMEI 2፣ ሞዴል ወይም SKU ይፈልጉ...',
      statusInStock: 'ክምችት ውስጥ',
      statusSold: 'ተሽጧል',
      statusReserved: 'ተይዟል',
      statusWarranty: 'የዋስትና ተመላሽ',
    },
    pos: {
      title: 'የሽያጭ መስኮት (POS)',
      subtitle: 'ስልኮችን በ IMEI እና ዕቃዎችን በብዛት ይሽጡ',
      cartTitle: 'የሽያጭ ደረሰኝ',
      emptyCart: 'ሽያጭ ለመጀመር ስልክ (IMEI) ወይም ተጨማሪ ዕቃ ይምረጡ።',
      selectImeiPrompt: 'IMEI ይምረጡ',
      customerSelect: 'ደንበኛ',
      walkInCustomer: 'ቀጥታ ገዢ ደንበኛ',
      paymentMethod: 'የክፍያ ዘዴ',
      discount: 'ቅናሽ (ብር)',
      subtotal: 'ንዑስ ድምር',
      total: 'ጠቅላላ ድምር',
      paidAmount: 'አሁን የተከፈለ (ብር)',
      completeSale: 'ሽያጩን አጠናቅቅ',
      saleCompleted: 'ሽያጭ ተመዝግቧል። ክምችት እና የደንበኛ ሂሳብ ተዘምኗል።',
      addToCart: 'ጨምር',
      outOfStock: 'ክምችት የለም',
    },
    common: {
      add: 'ጨምር',
      save: 'አስቀምጥ',
      cancel: 'ሰርዝ',
      edit: 'አስተካክል',
      delete: 'አጥፋ',
      confirmDeleteTitle: 'መሰረዝን ያረጋግጡ',
      confirmDeleteMessage: 'ይህን መዝገብ እስከመጨረሻው መሰረዝ ይፈልጋሉ?',
      search: 'ፈልግ',
      filter: 'አጣራ',
      status: 'ሁኔታ',
      actions: 'ተግባራት',
      date: 'ቀን',
      amount: 'መጠን',
      branch: 'ቅርንጫፍ',
      noRecords: 'ምንም መዝገብ አልተገኘም።',
      totalCount: 'መዝገቦች',
      demoOnlyWarning: 'ጊዜያዊ የሙከራ ዕይታ — በቋሚነት ለማስቀመጥ በ Google ይግቡ',
    },
    login: {
      heading: 'ወደ ab mobil.com ይግቡ',
      subheading: 'ስማርትፎን፣ ባለሁለት ሲም IMEI ክምችት፣ የሽያጭ መስኮት እና የደንበኛ ብድር አስተዳደር።',
      emailLabel: 'የስራ ኢሜይል',
      passwordLabel: 'የይለፍ ቃል',
      branchLabel: 'ቅርንጫፍ ይምረጡ',
      signInButton: 'በጊዜያዊ የሙከራ ሁኔታ ግባ',
      googleSignInButton: 'በ Google ይግቡ',
      previewDemoButton: 'ጊዜያዊ ሙከራ (አይቀመጥም)',
      demoRoleHint: 'ወይም በጊዜያዊ የሙከራ መገለጫ ይሞክሩ:',
      phase1Notice:
        'በ Google ሲገቡ መረጃዎ በቋሚነት ወደ ዳታቤዝ ይቀመጣል። ጊዜያዊ ሙከራ ገጹ ሲታደስ ይጠፋል።',
    },
    invite: {
      copyLink: 'ሊንክ ቅዳ',
      copied: 'ተቀድቷል',
      modalTitle: 'የሰራተኛ መጋበዣ ሊንክ ተዘጋጅቷል',
      modalDesc:
        'ይህን የመቀላቀያ ሊንክ ለሰራተኛው ይላኩ። ሰራተኛው ሊንኩን ከፍቶ ከታች በተጠቀሰው Google ኢሜይል መግባት አለበት፡',
      linkLabel: 'የመቀላቀያ ሊንክ',
      expectedEmailLabel: 'የተመደበ Google ኢሜይል',
      loginBanner:
        'የሰራተኛ ግብዣ ሊንክ ተገኝቷል። ወደ ሱቁ ሲስተም ለመግባት በተጋበዙበት Google ኢሜይል ይግቡ።',
      joinedSuccess: 'ወደ ሱቁ ሲስተም በተሳካ ሁኔታ ገብተዋል፡',
      emailMismatch: 'ይህ ግብዣ ለሌላ Google ኢሜይል የተዘጋጀ ነው፡',
      inviteInvalid: 'ይህ የግብዣ ሊንክ ልክ አይደለም ወይም ታግዷል።',
      close: 'ዝጋ',
    },
    ai: {
      buttonLabel: 'ረዳት ቦት',
      title: 'የሞባይል ሱቅ ረዳት',
      subtitle: 'ስለ ሱቁ፣ ስልኮች፣ ተጨማሪ ዕቃዎች፣ ሽያጭ እና ዋስትና ፈጣን መረጃ',
      placeholder: 'ጥያቄዎን በአማርኛ ይጻፉ...',
      send: 'ላክ',
      thinking: 'የሱቁን መረጃ በመፈተሽ ላይ...',
      clear: 'አጽዳ',
      welcome:
        'ሰላም! እንኳን ወደ ሞባይል ሱቃችን በደህና መጡ። ስለ ስልኮች፣ ቻርጀር፣ ፓወርባንክ፣ ሽያጭ፣ ክምችት፣ IMEI ወይም የደንበኛ ብድር መጠየቅ ይችላሉ።',
      errorFallback: 'ረዳቱን አሁን ማግኘት አልተቻለም። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
      quickPrompts: [
        'ስለ ሞባይል ሱቁ መረጃ ስጠኝ',
        'በየስልኩ ስም፣ ቻርጀር፣ ፓወርባንክ፣ ስክሪን፣ ፍላሽ፣ ባትሪ እና ያለቀ እቃ በስም ስንት እንደቀረ ንገረኝ',
        'የዛሬውን ሽያጭ እና ትርፍ አጠቃልል',
        'ያልተከፈለ የደንበኞች ዕዳ ስንት ነው?',
      ],
    },
  },
};

export function getRoleLabel(role: string, lang: Language): string {
  if (lang === 'am') {
    switch (role) {
      case 'owner':
        return 'ባለቤት';
      case 'manager':
        return 'ስራ አስኪያጅ';
      case 'cashier':
        return 'ገንዘብ ተቀባይ';
      case 'inventory_clerk':
        return 'የክምችት ሰራተኛ';
      default:
        return role.replace('_', ' ');
    }
  }
  switch (role) {
    case 'owner':
      return 'Owner';
    case 'manager':
      return 'Manager';
    case 'cashier':
      return 'Cashier';
    case 'inventory_clerk':
      return 'Inventory Clerk';
    default:
      return role.replace('_', ' ');
  }
}

export function getPaymentMethodLabel(method: string, lang: Language): string {
  if (lang === 'am') {
    switch (method) {
      case 'cash':
        return 'ጥሬ ገንዘብ (ብር)';
      case 'telebirr':
        return 'ቴሌብር';
      case 'cbe_transfer':
        return 'የንግድ ባንክ (CBE) ዝውውር';
      case 'credit':
        return 'ብድር / በከፊል';
      default:
        return method.replace('_', ' ');
    }
  }
  switch (method) {
    case 'cash':
      return 'Cash (ETB)';
    case 'telebirr':
      return 'Telebirr';
    case 'cbe_transfer':
      return 'CBE Bank Transfer';
    case 'credit':
      return 'Credit / Partial';
    default:
      return method.replace('_', ' ');
  }
}

export function getDeviceConditionLabel(condition: string, lang: Language): string {
  if (lang === 'am') {
    switch (condition) {
      case 'brand_new':
        return 'አዲስ (የታሸገ)';
      case 'open_box':
        return 'ሳጥን የተከፈተ';
      case 'used':
        return 'ያገለገለ';
      default:
        return condition.replace('_', ' ');
    }
  }
  switch (condition) {
    case 'brand_new':
      return 'Brand New (Sealed)';
    case 'open_box':
      return 'Open Box';
    case 'used':
      return 'Pre-Owned / Used';
    default:
      return condition.replace('_', ' ');
  }
}

export function getPurchaseStatusLabel(status: string, lang: Language): string {
  if (lang === 'am') {
    switch (status) {
      case 'paid':
        return 'ተከፍሏል';
      case 'partial':
        return 'በከፊል የተከፈለ';
      case 'unpaid':
        return 'ያልተከፈለ (ዕዳ)';
      default:
        return status;
    }
  }
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'partial':
      return 'Partial';
    case 'unpaid':
      return 'Unpaid (Payable)';
    default:
      return status;
  }
}

export function getExpenseCategoryLabel(category: string, lang: Language): string {
  if (lang === 'am') {
    switch (category) {
      case 'rent':
        return 'ኪራይ';
      case 'utilities':
        return 'መብራት / ውሃ / ኢንተርኔት';
      case 'salaries':
        return 'ደመወዝ';
      case 'marketing':
        return 'ማስታወቂያ';
      case 'logistics':
        return 'ትራንስፖርት / ማጓጓዣ';
      case 'other':
        return 'ሌላ';
      default:
        return category;
    }
  }
  switch (category) {
    case 'rent':
      return 'Rent';
    case 'utilities':
      return 'Utilities';
    case 'salaries':
      return 'Salaries';
    case 'marketing':
      return 'Marketing';
    case 'logistics':
      return 'Logistics';
    case 'other':
      return 'Other';
    default:
      return category;
  }
}

export function getWarrantyStatusLabel(status: string, lang: Language): string {
  if (lang === 'am') {
    switch (status) {
      case 'intake':
        return 'ተቀብሏል';
      case 'diagnosing':
        return 'በምርመራ ላይ';
      case 'supplier_rma':
        return 'ወደ አቅራቢ ተልኳል';
      case 'resolved':
        return 'ተጠናቋል';
      default:
        return status.replace('_', ' ');
    }
  }
  switch (status) {
    case 'intake':
      return 'Intake';
    case 'diagnosing':
      return 'Diagnosing';
    case 'supplier_rma':
      return 'Supplier RMA';
    case 'resolved':
      return 'Resolved';
    default:
      return status.replace('_', ' ');
  }
}

export function getImeiStatusLabel(status: string, lang: Language): string {
  const it = translations[lang].imei;
  switch (status) {
    case 'in_stock':
      return it.statusInStock;
    case 'sold':
      return it.statusSold;
    case 'reserved':
      return it.statusReserved;
    case 'warranty_return':
      return it.statusWarranty;
    default:
      return status.replace('_', ' ');
  }
}

