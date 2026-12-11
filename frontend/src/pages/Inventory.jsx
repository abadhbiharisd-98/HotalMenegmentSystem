import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Boxes,
  Package,
  Plus,
  Search,
  RefreshCw,
  X,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  SlidersHorizontal,
  Edit2,
  Trash2,
  TrendingUp,
  Receipt,
  ShoppingCart,
  Layers,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Clock,
  Flame,
} from 'lucide-react'
import { inventoryAPI, invoiceAPI } from '../services/api'
import SummaryCard from '../components/dashboard/SummaryCard'

const UNITS = [
  { value: 'piece', label: 'Piece (pc)' },
  { value: 'packet', label: 'Packet (pkt)' },
  { value: 'kg', label: 'Kilogram (kg)' },
  { value: 'litre', label: 'Litre (L)' },
  { value: 'bottle', label: 'Bottle (btl)' },
  { value: 'box', label: 'Box (bx)' },
  { value: 'set', label: 'Set (st)' },
  { value: 'portion', label: 'Portion (pt)' },
]

const GST_RATES = [
  { value: 0, label: '0% (Exempt)' },
  { value: 5, label: '5% (Standard Essential)' },
  { value: 12, label: '12% (Standard Hotel Service)' },
  { value: 18, label: '18% (Luxury & Hospitality)' },
  { value: 28, label: '28% (Premium Amenities)' },
]

// Safe response helpers handling both direct data and axios-intercepted data
const isResSuccess = (res) => {
  if (!res) return false
  if (res.success === true) return true
  if (res.data?.success === true) return true
  if (res.status === 200 || res.status === 201) return true
  return false
}

const extractData = (res) => {
  if (!res) return null
  if (res.success && res.data !== undefined) return res.data
  if (res.data?.success && res.data?.data !== undefined) return res.data.data
  if (res.data !== undefined) return res.data
  return res
}

export default function Inventory() {
  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'items' | 'services' | 'categories' | 'movements'
  const [toast, setToast] = useState(null)
  const [, setLoading] = useState(false)

  // Dashboard Stats
  const [stats, setStats] = useState({
    activeItemsCount: 0,
    activeServicesCount: 0,
    totalStockValuation: 0,
    lowStockCount: 0,
    todayItemSales: 0,
    todayServiceSales: 0,
    recentMovementsCount: 0,
  })

  // Low stock alerts
  const [lowStockAlerts, setLowStockAlerts] = useState([])

  // Items State
  const [items, setItems] = useState([])
  const [itemsTotal, setItemsTotal] = useState(0)
  const [itemSearch, setItemSearch] = useState('')
  const [itemCategoryFilter, setItemCategoryFilter] = useState('all')
  const [itemStockFilter, setItemStockFilter] = useState('all')
  const [itemsPage, setItemsPage] = useState(1)
  const [categories, setCategories] = useState([])

  // Services State
  const [services, setServices] = useState([])
  const [serviceSearch, setServiceSearch] = useState('')
  const [serviceStatusFilter, setServiceStatusFilter] = useState('all')

  // Movements State
  const [movements, setMovements] = useState([])
  const [movementsTotal, setMovementsTotal] = useState(0)
  const [movementItemFilter, setMovementItemFilter] = useState('all')
  const [movementTypeFilter, setMovementTypeFilter] = useState('all')
  const [movementsPage, setMovementsPage] = useState(1)

  // Billable Catalog for dropdowns
  const [billableCatalog, setBillableCatalog] = useState({ items: [], services: [] })

  // Open/Unpaid Invoices for Guest Billing Integration
  const [openInvoices, setOpenInvoices] = useState([])

  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [itemFormData, setItemFormData] = useState({
    category_id: '',
    name: '',
    sku: '',
    description: '',
    purchase_price: '',
    selling_price: '',
    current_stock: '0',
    min_stock_level: '5',
    unit: 'piece',
    status: 'active',
  })

  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false)
  const [editingService, setEditingService] = useState(null)
  const [serviceFormData, setServiceFormData] = useState({
    name: '',
    description: '',
    service_price: '',
    tax_rate: '18',
    status: 'active',
  })

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState(null)
  const [categoryFormData, setCategoryFormData] = useState({
    name: '',
    description: '',
    status: 'active',
  })

  const [isStockModalOpen, setIsStockModalOpen] = useState(false)
  const [stockOpType, setStockOpType] = useState('in') // 'in' | 'out' | 'adjust'
  const [stockFormData, setStockFormData] = useState({
    item_id: '',
    quantity: '',
    unit_price: '',
    reference_no: '',
    reason: '',
    adjustment_type: 'add', // for adjust: 'add' | 'subtract'
  })

  const [isBillingModalOpen, setIsBillingModalOpen] = useState(false)
  const [billingFormData, setBillingFormData] = useState({
    invoice_id: '',
    item_type: 'item', // 'item' | 'service'
    item_id: '',
    service_id: '',
    quantity: 1,
    unit_price: '',
    tax_rate: '18',
  })

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4500)
  }

  // Load Initial Data
  const loadStatsAndAlerts = useCallback(async () => {
    try {
      const [statsRes, alertsRes] = await Promise.all([
        inventoryAPI.getStats(),
        inventoryAPI.getLowStockAlerts(),
      ])
      const statsPayload = extractData(statsRes)
      if (statsPayload) {
        setStats((prev) => ({ ...prev, ...statsPayload }))
      }
      const alertsPayload = extractData(alertsRes)
      if (Array.isArray(alertsPayload)) {
        setLowStockAlerts(alertsPayload)
      }
    } catch (err) {
      console.error('Failed to load stats/alerts:', err)
    }
  }, [])

  const loadCategories = useCallback(async () => {
    try {
      const res = await inventoryAPI.getCategories()
      const cats = extractData(res)
      if (Array.isArray(cats)) {
        setCategories(cats)
      }
    } catch (err) {
      console.error('Failed to load categories:', err)
    }
  }, [])

  const loadItems = useCallback(async () => {
    try {
      setLoading(true)
      const params = {
        page: itemsPage,
        limit: 10,
        search: itemSearch || undefined,
        category_id: itemCategoryFilter !== 'all' ? itemCategoryFilter : undefined,
      }
      if (itemStockFilter === 'low_stock') params.low_stock = true
      if (itemStockFilter === 'out_of_stock') params.out_of_stock = true
      if (itemStockFilter === 'active' || itemStockFilter === 'inactive') params.status = itemStockFilter

      const res = await inventoryAPI.getItems(params)
      const itemsPayload = extractData(res)
      if (itemsPayload?.items) {
        setItems(itemsPayload.items)
        setItemsTotal(itemsPayload.pagination?.total || itemsPayload.items.length)
      } else if (Array.isArray(itemsPayload)) {
        setItems(itemsPayload)
        setItemsTotal(itemsPayload.length)
      }
    } catch (err) {
      console.error('Failed to load items:', err)
    } finally {
      setLoading(false)
    }
  }, [itemsPage, itemSearch, itemCategoryFilter, itemStockFilter])

  const loadServices = useCallback(async () => {
    try {
      setLoading(true)
      const params = {
        search: serviceSearch || undefined,
        status: serviceStatusFilter !== 'all' ? serviceStatusFilter : undefined,
      }
      const res = await inventoryAPI.getServices(params)
      const svcs = extractData(res)
      if (Array.isArray(svcs)) {
        setServices(svcs)
      }
    } catch (err) {
      console.error('Failed to load services:', err)
    } finally {
      setLoading(false)
    }
  }, [serviceSearch, serviceStatusFilter])

  const loadMovements = useCallback(async () => {
    try {
      setLoading(true)
      const params = {
        page: movementsPage,
        limit: 15,
        item_id: movementItemFilter !== 'all' ? movementItemFilter : undefined,
        movement_type: movementTypeFilter !== 'all' ? movementTypeFilter : undefined,
      }
      const res = await inventoryAPI.getMovements(params)
      const movsPayload = extractData(res)
      if (movsPayload?.movements) {
        setMovements(movsPayload.movements)
        setMovementsTotal(movsPayload.pagination?.total || movsPayload.movements.length)
      } else if (Array.isArray(movsPayload)) {
        setMovements(movsPayload)
        setMovementsTotal(movsPayload.length)
      }
    } catch (err) {
      console.error('Failed to load movements:', err)
    } finally {
      setLoading(false)
    }
  }, [movementsPage, movementItemFilter, movementTypeFilter])

  const loadBillableAndInvoices = useCallback(async () => {
    try {
      const [catalogRes, invoicesRes] = await Promise.all([
        inventoryAPI.getBillableCatalog(),
        invoiceAPI.getAllInvoices({ limit: 100 }),
      ])
      const catData = extractData(catalogRes)
      if (catData?.items) {
        setBillableCatalog(catData)
      }
      const invData = extractData(invoicesRes)
      const all = Array.isArray(invData) ? invData : (invData?.invoices || [])
      const eligible = all.filter(
        (inv) => inv.payment_status === 'unpaid' || inv.payment_status === 'partial'
      )
      setOpenInvoices(eligible)
    } catch (err) {
      console.error('Failed to load catalog/invoices:', err)
    }
  }, [])

  useEffect(() => {
    const id = setTimeout(() => {
      loadStatsAndAlerts()
      loadCategories()
    }, 0)
    return () => clearTimeout(id)
  }, [loadStatsAndAlerts, loadCategories])

  useEffect(() => {
    if (activeTab === 'items' || activeTab === 'overview') {
      const id = setTimeout(() => { loadItems() }, 0)
      return () => clearTimeout(id)
    }
  }, [activeTab, loadItems])

  useEffect(() => {
    if (activeTab === 'services') {
      const id = setTimeout(() => { loadServices() }, 0)
      return () => clearTimeout(id)
    }
  }, [activeTab, loadServices])

  useEffect(() => {
    if (activeTab === 'movements' || activeTab === 'overview') {
      const id = setTimeout(() => { loadMovements() }, 0)
      return () => clearTimeout(id)
    }
  }, [activeTab, loadMovements])

  // Refresh all
  const handleRefresh = () => {
    loadStatsAndAlerts()
    loadCategories()
    if (activeTab === 'items') loadItems()
    if (activeTab === 'services') loadServices()
    if (activeTab === 'movements') loadMovements()
    showToast('Inventory & Catalog data refreshed', 'success')
  }

  // --- ITEM CRUD ---
  const handleOpenItemModal = (item = null) => {
    if (item) {
      setEditingItem(item)
      setItemFormData({
        category_id: item.category_id || '',
        name: item.name,
        sku: item.sku,
        description: item.description || '',
        purchase_price: item.purchase_price,
        selling_price: item.selling_price,
        current_stock: item.current_stock,
        min_stock_level: item.min_stock_level,
        unit: item.unit,
        status: item.status,
      })
    } else {
      setEditingItem(null)
      setItemFormData({
        category_id: categories[0]?.id || '',
        name: '',
        sku: `SKU-${Date.now().toString().slice(-6)}`,
        description: '',
        purchase_price: '',
        selling_price: '',
        current_stock: '0',
        min_stock_level: '5',
        unit: 'piece',
        status: 'active',
      })
    }
    setIsItemModalOpen(true)
  }

  const handleSaveItem = async (e) => {
    e.preventDefault()
    try {
      if (!itemFormData.name || !itemFormData.sku || !itemFormData.category_id) {
        showToast('Item Name, SKU and Category are required', 'error')
        return
      }
      if (Number(itemFormData.selling_price) < 0 || Number(itemFormData.purchase_price) < 0) {
        showToast('Prices must be non-negative', 'error')
        return
      }

      const payload = {
        category_id: itemFormData.category_id,
        name: itemFormData.name.trim(),
        sku: itemFormData.sku.trim().toUpperCase(),
        description: itemFormData.description.trim(),
        purchase_price: Number(itemFormData.purchase_price) || 0,
        selling_price: Number(itemFormData.selling_price) || 0,
        current_stock: Number(itemFormData.current_stock) || 0,
        min_stock_level: Number(itemFormData.min_stock_level) || 0,
        unit: itemFormData.unit,
        status: itemFormData.status,
      }

      if (editingItem) {
        const res = await inventoryAPI.updateItem(editingItem.id, payload)
        if (isResSuccess(res)) {
          showToast(`Item "${payload.name}" updated successfully`)
        }
      } else {
        const res = await inventoryAPI.createItem(payload)
        if (isResSuccess(res)) {
          showToast(`Item "${payload.name}" added to inventory`)
        }
      }
      setIsItemModalOpen(false)
      loadItems()
      loadStatsAndAlerts()
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Error saving item', 'error')
    }
  }

  const handleDeleteItem = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate item "${name}"?`)) return
    try {
      const res = await inventoryAPI.deleteItem(id)
      if (isResSuccess(res)) {
        showToast(`Item "${name}" deactivated`)
        loadItems()
        loadStatsAndAlerts()
      }
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Error deactivating item', 'error')
    }
  }

  // --- SERVICE CRUD ---
  const handleOpenServiceModal = (service = null) => {
    if (service) {
      setEditingService(service)
      setServiceFormData({
        name: service.name,
        description: service.description || '',
        service_price: service.service_price,
        tax_rate: service.tax_rate,
        status: service.status,
      })
    } else {
      setEditingService(null)
      setServiceFormData({
        name: '',
        description: '',
        service_price: '',
        tax_rate: '18',
        status: 'active',
      })
    }
    setIsServiceModalOpen(true)
  }

  const handleSaveService = async (e) => {
    e.preventDefault()
    try {
      if (!serviceFormData.name || !serviceFormData.service_price) {
        showToast('Service Name and Price are required', 'error')
        return
      }

      const payload = {
        name: serviceFormData.name.trim(),
        description: serviceFormData.description.trim(),
        service_price: Number(serviceFormData.service_price),
        servicePrice: Number(serviceFormData.service_price),
        tax_rate: Number(serviceFormData.tax_rate) || 0,
        taxRate: Number(serviceFormData.tax_rate) || 0,
        status: serviceFormData.status,
      }

      if (editingService) {
        const res = await inventoryAPI.updateService(editingService.id, payload)
        if (isResSuccess(res)) {
          showToast(`Service "${payload.name}" updated successfully`)
        }
      } else {
        const res = await inventoryAPI.createService(payload)
        if (isResSuccess(res)) {
          showToast(`Service "${payload.name}" added to services catalog`)
        }
      }
      setIsServiceModalOpen(false)
      loadServices()
      loadStatsAndAlerts()
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Error saving service', 'error')
    }
  }

  const handleDeleteService = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate service "${name}"?`)) return
    try {
      const res = await inventoryAPI.deleteService(id)
      if (isResSuccess(res)) {
        showToast(`Service "${name}" deactivated`)
        loadServices()
        loadStatsAndAlerts()
      }
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Error deactivating service', 'error')
    }
  }

  // --- CATEGORY CRUD ---
  const handleOpenCategoryModal = (cat = null) => {
    if (cat) {
      setEditingCategory(cat)
      setCategoryFormData({
        name: cat.name,
        description: cat.description || '',
        status: cat.status,
      })
    } else {
      setEditingCategory(null)
      setCategoryFormData({
        name: '',
        description: '',
        status: 'active',
      })
    }
    setIsCategoryModalOpen(true)
  }

  const handleSaveCategory = async (e) => {
    e.preventDefault()
    try {
      if (!categoryFormData.name) {
        showToast('Category Name is required', 'error')
        return
      }
      const payload = {
        name: categoryFormData.name.trim(),
        description: categoryFormData.description.trim(),
        status: categoryFormData.status,
      }
      if (editingCategory) {
        const res = await inventoryAPI.updateCategory(editingCategory.id, payload)
        if (isResSuccess(res)) {
          showToast(`Category "${payload.name}" updated successfully`)
        }
      } else {
        const res = await inventoryAPI.createCategory(payload)
        if (isResSuccess(res)) {
          showToast(`Category "${payload.name}" created`)
        }
      }
      setIsCategoryModalOpen(false)
      loadCategories()
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Error saving category', 'error')
    }
  }

  const handleDeleteCategory = async (id, name) => {
    if (!window.confirm(`Are you sure you want to deactivate or remove category "${name}"?`)) return
    try {
      const res = await inventoryAPI.deleteCategory(id)
      if (isResSuccess(res)) {
        showToast(`Category "${name}" updated/deactivated`)
        loadCategories()
      }
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Cannot delete category with items', 'error')
    }
  }

  // --- STOCK OPERATIONS ---
  const handleOpenStockModal = (opType = 'in', preselectedItemId = '') => {
    setStockOpType(opType)
    setStockFormData({
      item_id: preselectedItemId || (items[0]?.id || ''),
      quantity: '',
      unit_price: '',
      reference_no: '',
      reason: '',
      adjustment_type: 'add',
    })
    setIsStockModalOpen(true)
  }

  const handleSaveStockOp = async (e) => {
    e.preventDefault()
    try {
      if (!stockFormData.item_id) {
        showToast('Please select an item', 'error')
        return
      }
      const qty = Number(stockFormData.quantity)
      if (!qty || qty <= 0) {
        showToast('Quantity must be greater than zero', 'error')
        return
      }

      if (stockOpType === 'in') {
        const res = await inventoryAPI.stockIn({
          item_id: stockFormData.item_id,
          itemId: stockFormData.item_id,
          quantity: qty,
          unit_price: stockFormData.unit_price ? Number(stockFormData.unit_price) : undefined,
          unitPrice: stockFormData.unit_price ? Number(stockFormData.unit_price) : undefined,
          reference_no: stockFormData.reference_no.trim() || undefined,
          referenceNo: stockFormData.reference_no.trim() || undefined,
          reason: stockFormData.reason.trim() || 'Stock In Purchase Receipt',
        })
        if (isResSuccess(res)) {
          showToast(`Stock In of ${qty} units recorded successfully`)
        }
      } else if (stockOpType === 'out') {
        const res = await inventoryAPI.stockOut({
          item_id: stockFormData.item_id,
          itemId: stockFormData.item_id,
          quantity: qty,
          reference_no: stockFormData.reference_no.trim() || undefined,
          referenceNo: stockFormData.reference_no.trim() || undefined,
          reason: stockFormData.reason.trim() || 'Internal Consumption / Disposal',
        })
        if (isResSuccess(res)) {
          showToast(`Stock Out of ${qty} units recorded successfully`)
        }
      } else if (stockOpType === 'adjust') {
        if (!stockFormData.reason.trim()) {
          showToast('Audit Reason is mandatory for manual adjustments', 'error')
          return
        }
        const res = await inventoryAPI.stockAdjust({
          item_id: stockFormData.item_id,
          itemId: stockFormData.item_id,
          adjustment_type: stockFormData.adjustment_type,
          adjustmentType: stockFormData.adjustment_type,
          quantity: qty,
          reference_no: stockFormData.reference_no.trim() || undefined,
          referenceNo: stockFormData.reference_no.trim() || undefined,
          reason: stockFormData.reason.trim(),
        })
        if (isResSuccess(res)) {
          showToast(`Stock adjusted (${stockFormData.adjustment_type} ${qty} units)`)
        }
      }

      setIsStockModalOpen(false)
      loadStatsAndAlerts()
      loadItems()
      loadMovements()
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Stock operation failed', 'error')
    }
  }

  // --- GUEST BILLING INTEGRATION ---
  const handleOpenBillingModal = async () => {
    await loadBillableAndInvoices()
    const firstItem = billableCatalog.items?.[0]
    setBillingFormData({
      invoice_id: openInvoices[0]?.id || '',
      item_type: 'item',
      item_id: firstItem?.id || '',
      service_id: '',
      quantity: 1,
      unit_price: firstItem?.selling_price || '',
      tax_rate: '18',
    })
    setIsBillingModalOpen(true)
  }

  const handleBillingTypeChange = (type) => {
    if (type === 'item') {
      const firstItem = billableCatalog.items?.[0]
      setBillingFormData((prev) => ({
        ...prev,
        item_type: 'item',
        item_id: firstItem?.id || '',
        service_id: '',
        unit_price: firstItem?.selling_price || '',
        tax_rate: '18',
      }))
    } else {
      const firstService = billableCatalog.services?.[0]
      setBillingFormData((prev) => ({
        ...prev,
        item_type: 'service',
        item_id: '',
        service_id: firstService?.id || '',
        unit_price: firstService?.service_price || '',
        tax_rate: firstService?.tax_rate || '18',
      }))
    }
  }

  const handleBillableSelectionChange = (id) => {
    if (billingFormData.item_type === 'item') {
      const found = billableCatalog.items.find((i) => i.id === id)
      setBillingFormData((prev) => ({
        ...prev,
        item_id: id,
        unit_price: found?.selling_price || '',
        tax_rate: '18',
      }))
    } else {
      const found = billableCatalog.services.find((s) => s.id === id)
      setBillingFormData((prev) => ({
        ...prev,
        service_id: id,
        unit_price: found?.service_price || '',
        tax_rate: found?.tax_rate || '18',
      }))
    }
  }

  const handleChargeToInvoice = async (e) => {
    e.preventDefault()
    try {
      if (!billingFormData.invoice_id) {
        showToast('Please select an active guest invoice', 'error')
        return
      }
      const qty = Number(billingFormData.quantity)
      if (!qty || qty <= 0) {
        showToast('Quantity must be greater than zero', 'error')
        return
      }

      const payload = {
        item_type: billingFormData.item_type,
        quantity: qty,
        unit_price: Number(billingFormData.unit_price),
        tax_rate: Number(billingFormData.tax_rate),
      }
      if (billingFormData.item_type === 'item') {
        payload.item_id = billingFormData.item_id
      } else {
        payload.service_id = billingFormData.service_id
      }

      const res = await inventoryAPI.addItemToInvoice(billingFormData.invoice_id, payload)
      if (isResSuccess(res)) {
        showToast('Item successfully charged to guest invoice & stock updated!')
        setIsBillingModalOpen(false)
        loadStatsAndAlerts()
        loadItems()
        loadMovements()
      }
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || 'Failed to bill item', 'error')
    }
  }

  // Calculation previews for billing modal
  const billingCalculations = useMemo(() => {
    const qty = Number(billingFormData.quantity) || 0
    const price = Number(billingFormData.unit_price) || 0
    const rate = Number(billingFormData.tax_rate) || 0
    const subtotal = Math.round(qty * price * 100) / 100
    const tax = Math.round(subtotal * (rate / 100) * 100) / 100
    const total = Math.round((subtotal + tax) * 100) / 100
    return { subtotal, tax, total }
  }, [billingFormData])

  // Selected item stock check for billing
  const selectedItemStock = useMemo(() => {
    if (billingFormData.item_type !== 'item' || !billingFormData.item_id) return null
    const found = billableCatalog.items?.find((i) => i.id === billingFormData.item_id)
    return found ? found.current_stock : null
  }, [billingFormData, billableCatalog])

  return (
    <div style={styles.pageContainer}>
      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            ...styles.toast,
            backgroundColor: toast.type === 'error' ? 'rgba(185, 28, 28, 0.95)' : 'rgba(21, 128, 61, 0.95)',
          }}
        >
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Section */}
      <div style={styles.header}>
        <div>
          <div style={styles.titleRow}>
            <Boxes size={30} color="#F3E5D0" />
            <h1 style={styles.title}>HOTEL INVENTORY & SERVICES</h1>
          </div>
          <p style={styles.subtitle}>
            GITA DEVI HOTEL Royal Amenities, Stock Control, Services Catalog & Guest Billing Integration
          </p>
        </div>

        <div style={styles.headerActions}>
          <button style={styles.btnHeroSecondary} onClick={handleRefresh}>
            <RefreshCw size={16} />
            <span>Refresh</span>
          </button>
          <button style={styles.btnHeroGold} onClick={handleOpenBillingModal}>
            <ShoppingCart size={16} />
            <span>Charge to Guest Bill</span>
          </button>
          <button style={styles.btnHeroPrimary} onClick={() => handleOpenStockModal('in')}>
            <TrendingUp size={16} />
            <span>Stock Movement</span>
          </button>
          <button style={styles.btnHeroPrimary} onClick={() => handleOpenItemModal()}>
            <Plus size={16} />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={styles.tabsContainer}>
        <button
          style={activeTab === 'overview' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('overview')}
        >
          <Sparkles size={16} />
          <span>Dashboard Overview</span>
        </button>
        <button
          style={activeTab === 'items' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('items')}
        >
          <Package size={16} />
          <span>Hotel Items ({stats.activeItemsCount})</span>
        </button>
        <button
          style={activeTab === 'services' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('services')}
        >
          <Receipt size={16} />
          <span>Hotel Services ({stats.activeServicesCount})</span>
        </button>
        <button
          style={activeTab === 'categories' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('categories')}
        >
          <Layers size={16} />
          <span>Categories ({categories.length})</span>
        </button>
        <button
          style={activeTab === 'movements' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('movements')}
        >
          <Clock size={16} />
          <span>Stock Audit Movements</span>
        </button>
      </div>

      {/* TAB 1: DASHBOARD OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={styles.tabContent}>
          {/* KPI Summary Cards */}
          <div style={styles.kpiGrid}>
            <SummaryCard
              title="ACTIVE ITEMS"
              value={stats.activeItemsCount}
              subtitle="Catalogued Hotel Products"
              icon={Package}
              badge="Ready to Bill"
              badgeColor="#1D4ED8"
              badgeBg="rgba(29, 78, 216, 0.10)"
            />
            <SummaryCard
              title="ACTIVE SERVICES"
              value={stats.activeServicesCount}
              subtitle="Hospitality & Amenities"
              icon={Receipt}
              badge="Configured GST"
              badgeColor="#6D28D9"
              badgeBg="rgba(109, 40, 217, 0.10)"
            />
            <SummaryCard
              title="TOTAL STOCK VALUE"
              value={`₹${Number(stats.totalStockValuation || 0).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}`}
              subtitle="Asset Valuation at Cost"
              icon={DollarSign}
              badge="Physical Stock"
              badgeColor="#6B0F2A"
              badgeBg="rgba(107, 15, 42, 0.10)"
            />
            <SummaryCard
              title="LOW STOCK ALERTS"
              value={stats.lowStockCount}
              subtitle="Below Minimum Threshold"
              icon={AlertTriangle}
              badge={stats.lowStockCount > 0 ? 'Action Needed' : 'Healthy'}
              badgeColor={stats.lowStockCount > 0 ? '#B91C1C' : '#15803D'}
              badgeBg={stats.lowStockCount > 0 ? 'rgba(185, 28, 28, 0.12)' : 'rgba(21, 128, 61, 0.12)'}
            />
            <SummaryCard
              title="TODAY'S ITEM SALES"
              value={`₹${Number(stats.todayItemSales || 0).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}`}
              subtitle="Billed from Invoices"
              icon={TrendingUp}
              badge="Daily Revenue"
              badgeColor="#15803D"
              badgeBg="rgba(21, 128, 61, 0.10)"
            />
            <SummaryCard
              title="TODAY'S SERVICE SALES"
              value={`₹${Number(stats.todayServiceSales || 0).toLocaleString('en-IN', {
                minimumFractionDigits: 2,
              })}`}
              subtitle="Laundry, Dining, etc."
              icon={Sparkles}
              badge="Daily Services"
              badgeColor="#BE123C"
              badgeBg="rgba(190, 18, 60, 0.10)"
            />
          </div>

          {/* Critical Low Stock Alert Table */}
          <div style={styles.sectionCard}>
            <div style={styles.sectionHeader}>
              <div style={styles.sectionTitleRow}>
                <Flame size={20} color="#B91C1C" />
                <h3 style={styles.sectionTitle}>CRITICAL LOW STOCK MONITOR</h3>
              </div>
              <span style={styles.badgeDanger}>{lowStockAlerts.length} Items Require Reorder</span>
            </div>

            {lowStockAlerts.length === 0 ? (
              <div style={styles.emptyState}>
                <CheckCircle2 size={40} color="#15803D" />
                <p style={styles.emptyText}>All hotel inventory levels are above configured threshold levels.</p>
              </div>
            ) : (
              <div style={styles.tableResponsive}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>ITEM & SKU</th>
                      <th style={styles.th}>CATEGORY</th>
                      <th style={styles.th}>CURRENT STOCK</th>
                      <th style={styles.th}>MIN LEVEL</th>
                      <th style={styles.th}>DEFICIT</th>
                      <th style={styles.th}>UNIT</th>
                      <th style={styles.th}>ACTIONS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockAlerts.map((alert) => (
                      <tr key={alert.id} style={styles.tr}>
                        <td style={styles.td}>
                          <div style={styles.itemName}>{alert.name}</div>
                          <div style={styles.itemSku}>{alert.sku}</div>
                        </td>
                        <td style={styles.td}>
                          <span style={styles.categoryBadge}>{alert.category_name}</span>
                        </td>
                        <td style={styles.td}>
                          <span style={alert.current_stock === 0 ? styles.stockZero : styles.stockLow}>
                            {alert.current_stock}
                          </span>
                        </td>
                        <td style={styles.td}>{alert.min_stock_level}</td>
                        <td style={styles.td}>
                          <span style={styles.deficitBadge}>
                            -{alert.deficit} {alert.unit}s
                          </span>
                        </td>
                        <td style={styles.td}>{alert.unit}</td>
                        <td style={styles.td}>
                          <button
                            style={styles.btnSmallGold}
                            onClick={() => handleOpenStockModal('in', alert.id)}
                          >
                            <ArrowDownRight size={14} />
                            <span>Quick Restock</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: HOTEL ITEMS MANAGEMENT */}
      {activeTab === 'items' && (
        <div style={styles.tabContent}>
          {/* Filter Bar */}
          <div style={styles.filterBar}>
            <div style={styles.searchWrapper}>
              <Search size={18} color="#6E5860" />
              <input
                type="text"
                placeholder="Search item name or SKU..."
                value={itemSearch}
                onChange={(e) => {
                  setItemSearch(e.target.value)
                  setItemsPage(1)
                }}
                style={styles.searchInput}
              />
              {itemSearch && (
                <button style={styles.clearBtn} onClick={() => setItemSearch('')}>
                  <X size={14} />
                </button>
              )}
            </div>

            <div style={styles.filterGroup}>
              <select
                value={itemCategoryFilter}
                onChange={(e) => {
                  setItemCategoryFilter(e.target.value)
                  setItemsPage(1)
                }}
                style={styles.selectInput}
              >
                <option value="all">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={itemStockFilter}
                onChange={(e) => {
                  setItemStockFilter(e.target.value)
                  setItemsPage(1)
                }}
                style={styles.selectInput}
              >
                <option value="all">All Stock Statuses</option>
                <option value="low_stock">Low Stock Alerts Only</option>
                <option value="out_of_stock">Out of Stock Only</option>
                <option value="active">Active Status</option>
                <option value="inactive">Inactive Status</option>
              </select>

              <button style={styles.btnGold} onClick={() => handleOpenItemModal()}>
                <Plus size={16} />
                <span>New Item</span>
              </button>
            </div>
          </div>

          {/* Items Table */}
          <div style={styles.sectionCard}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>SKU</th>
                    <th style={styles.th}>ITEM NAME</th>
                    <th style={styles.th}>CATEGORY</th>
                    <th style={styles.th}>COST PRICE</th>
                    <th style={styles.th}>SELLING PRICE</th>
                    <th style={styles.th}>STOCK LEVEL</th>
                    <th style={styles.th}>UNIT</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={styles.th}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={styles.emptyTd}>
                        No hotel items match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const isLow = Number(item.current_stock) <= Number(item.min_stock_level)
                      const isZero = Number(item.current_stock) === 0
                      return (
                        <tr key={item.id} style={styles.tr}>
                          <td style={styles.td}>
                            <span style={styles.skuTag}>{item.sku}</span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.itemName}>{item.name}</div>
                            {item.description && (
                              <div style={styles.itemDesc}>{item.description}</div>
                            )}
                          </td>
                          <td style={styles.td}>
                            <span style={styles.categoryBadge}>{item.category_name}</span>
                          </td>
                          <td style={styles.td}>
                            ₹{Number(item.purchase_price).toFixed(2)}
                          </td>
                          <td style={styles.td}>
                            <span style={styles.goldText}>₹{Number(item.selling_price).toFixed(2)}</span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.stockCol}>
                              <span
                                style={
                                  isZero
                                    ? styles.stockZero
                                    : isLow
                                      ? styles.stockLow
                                      : styles.stockNormal
                                }
                              >
                                {item.current_stock}
                              </span>
                              <span style={styles.minStockText}>min: {item.min_stock_level}</span>
                            </div>
                          </td>
                          <td style={styles.td}>{item.unit}</td>
                          <td style={styles.td}>
                            <span
                              style={
                                item.status === 'active'
                                  ? styles.badgeSuccess
                                  : styles.badgeInactive
                              }
                            >
                              {item.status.toUpperCase()}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.actionRow}>
                              <button
                                style={styles.iconBtn}
                                title="Record Stock Movement"
                                onClick={() => handleOpenStockModal('in', item.id)}
                              >
                                <TrendingUp size={15} color="#6B0F2A" />
                              </button>
                              <button
                                style={styles.iconBtn}
                                title="Edit Item"
                                onClick={() => handleOpenItemModal(item)}
                              >
                                <Edit2 size={15} color="#1D4ED8" />
                              </button>
                              <button
                                style={styles.iconBtn}
                                title={item.status === 'active' ? 'Deactivate' : 'Activate'}
                                onClick={() => handleDeleteItem(item.id, item.name)}
                              >
                                <Trash2 size={15} color="#B91C1C" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div style={styles.paginationBar}>
              <span style={styles.paginationText}>
                Showing {items.length} of {itemsTotal} items
              </span>
              <div style={styles.paginationControls}>
                <button
                  style={styles.pageBtn}
                  disabled={itemsPage === 1}
                  onClick={() => setItemsPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                </button>
                <span style={styles.pageNumber}>Page {itemsPage}</span>
                <button
                  style={styles.pageBtn}
                  disabled={itemsPage * 10 >= itemsTotal}
                  onClick={() => setItemsPage((p) => p + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HOTEL SERVICES MANAGEMENT */}
      {activeTab === 'services' && (
        <div style={styles.tabContent}>
          <div style={styles.filterBar}>
            <div style={styles.searchWrapper}>
              <Search size={18} color="#6E5860" />
              <input
                type="text"
                placeholder="Search services (e.g., Laundry, Extra Bed, Airport Transfer)..."
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                style={styles.searchInput}
              />
            </div>

            <div style={styles.filterGroup}>
              <select
                value={serviceStatusFilter}
                onChange={(e) => setServiceStatusFilter(e.target.value)}
                style={styles.selectInput}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive Only</option>
              </select>

              <button style={styles.btnGold} onClick={() => handleOpenServiceModal()}>
                <Plus size={16} />
                <span>New Service</span>
              </button>
            </div>
          </div>

          <div style={styles.sectionCard}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>SERVICE NAME</th>
                    <th style={styles.th}>DESCRIPTION</th>
                    <th style={styles.th}>BASE PRICE</th>
                    <th style={styles.th}>GST TAX RATE</th>
                    <th style={styles.th}>TOTAL INCL. GST</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={styles.th}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {services.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={styles.emptyTd}>
                        No hotel services found.
                      </td>
                    </tr>
                  ) : (
                    services.map((svc) => {
                      const base = Number(svc.service_price) || 0
                      const rate = Number(svc.tax_rate) || 0
                      const totalWithTax = base + (base * rate) / 100
                      return (
                        <tr key={svc.id} style={styles.tr}>
                          <td style={styles.td}>
                            <div style={styles.itemName}>{svc.name}</div>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.itemDesc}>{svc.description || '—'}</div>
                          </td>
                          <td style={styles.td}>₹{base.toFixed(2)}</td>
                          <td style={styles.td}>
                            <span style={styles.taxBadge}>{rate}% GST</span>
                          </td>
                          <td style={styles.td}>
                            <span style={styles.goldText}>₹{totalWithTax.toFixed(2)}</span>
                          </td>
                          <td style={styles.td}>
                            <span
                              style={
                                svc.status === 'active'
                                  ? styles.badgeSuccess
                                  : styles.badgeInactive
                              }
                            >
                              {svc.status.toUpperCase()}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.actionRow}>
                              <button
                                style={styles.iconBtn}
                                title="Edit Service"
                                onClick={() => handleOpenServiceModal(svc)}
                              >
                                <Edit2 size={15} color="#1D4ED8" />
                              </button>
                              <button
                                style={styles.iconBtn}
                                title={svc.status === 'active' ? 'Deactivate' : 'Activate'}
                                onClick={() => handleDeleteService(svc.id, svc.name)}
                              >
                                <Trash2 size={15} color="#B91C1C" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CATEGORY MANAGEMENT */}
      {activeTab === 'categories' && (
        <div style={styles.tabContent}>
          <div style={styles.filterBar}>
            <div style={styles.tabTitleBox}>
              <h3 style={styles.sectionTitle}>ITEM CATEGORIES</h3>
              <p style={styles.itemDesc}>Organize hotel products into structured operational categories</p>
            </div>
            <button style={styles.btnGold} onClick={() => handleOpenCategoryModal()}>
              <Plus size={16} />
              <span>New Category</span>
            </button>
          </div>

          <div style={styles.sectionCard}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>CATEGORY NAME</th>
                    <th style={styles.th}>DESCRIPTION</th>
                    <th style={styles.th}>ITEM COUNT</th>
                    <th style={styles.th}>STATUS</th>
                    <th style={styles.th}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((cat) => (
                    <tr key={cat.id} style={styles.tr}>
                      <td style={styles.td}>
                        <div style={styles.itemName}>{cat.name}</div>
                      </td>
                      <td style={styles.td}>{cat.description || '—'}</td>
                      <td style={styles.td}>
                        <span style={styles.categoryCountBadge}>
                          {cat.item_count || 0} Items
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={
                            cat.status === 'active' ? styles.badgeSuccess : styles.badgeInactive
                          }
                        >
                          {cat.status.toUpperCase()}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={styles.actionRow}>
                          <button
                            style={styles.iconBtn}
                            title="Edit Category"
                            onClick={() => handleOpenCategoryModal(cat)}
                          >
                            <Edit2 size={15} color="#1D4ED8" />
                          </button>
                          <button
                            style={styles.iconBtn}
                            title="Deactivate/Delete Category"
                            onClick={() => handleDeleteCategory(cat.id, cat.name)}
                          >
                            <Trash2 size={15} color="#B91C1C" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STOCK MOVEMENTS AUDIT HISTORY */}
      {activeTab === 'movements' && (
        <div style={styles.tabContent}>
          <div style={styles.filterBar}>
            <div style={styles.filterGroup}>
              <select
                value={movementItemFilter}
                onChange={(e) => {
                  setMovementItemFilter(e.target.value)
                  setMovementsPage(1)
                }}
                style={styles.selectInput}
              >
                <option value="all">All Items</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.sku})
                  </option>
                ))}
              </select>

              <select
                value={movementTypeFilter}
                onChange={(e) => {
                  setMovementTypeFilter(e.target.value)
                  setMovementsPage(1)
                }}
                style={styles.selectInput}
              >
                <option value="all">All Movement Types</option>
                <option value="purchase_in">Purchase In (+)</option>
                <option value="guest_billing">Guest Billing (-)</option>
                <option value="issue_out">Internal Consumption / Issue (-)</option>
                <option value="adjustment_add">Manual Adjustment (+)</option>
                <option value="adjustment_sub">Manual Adjustment (-)</option>
              </select>
            </div>
            <button style={styles.btnGold} onClick={() => handleOpenStockModal('adjust')}>
              <SlidersHorizontal size={16} />
              <span>Manual Adjustment</span>
            </button>
          </div>

          <div style={styles.sectionCard}>
            <div style={styles.tableResponsive}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>DATE & TIME</th>
                    <th style={styles.th}>ITEM</th>
                    <th style={styles.th}>MOVEMENT TYPE</th>
                    <th style={styles.th}>QTY CHANGE</th>
                    <th style={styles.th}>STOCK PROGRESSION</th>
                    <th style={styles.th}>REF / INVOICE</th>
                    <th style={styles.th}>REASON / REMARKS</th>
                    <th style={styles.th}>AUTHOR</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={styles.emptyTd}>
                        No stock movement records found.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => {
                      const isAddition =
                        m.movement_type === 'purchase_in' || m.movement_type === 'adjustment_add'
                      return (
                        <tr key={m.id} style={styles.tr}>
                          <td style={styles.td}>
                            <div style={styles.dateText}>
                              {new Date(m.created_at).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </div>
                            <div style={styles.timeText}>
                              {new Date(m.created_at).toLocaleTimeString('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.itemName}>{m.item_name}</div>
                            <div style={styles.itemSku}>{m.item_sku}</div>
                          </td>
                          <td style={styles.td}>
                            <span
                              style={{
                                ...styles.movementBadge,
                                ...(isAddition ? styles.badgeAdd : styles.badgeSub),
                              }}
                            >
                              {m.movement_type.toUpperCase().replace('_', ' ')}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <span
                              style={isAddition ? styles.qtyTextAdd : styles.qtyTextSub}
                            >
                              {isAddition ? `+${m.quantity}` : `-${m.quantity}`} {m.unit || ''}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.stockProgression}>
                              <span>{m.previous_stock}</span>
                              <span style={styles.arrowGold}>→</span>
                              <span style={{ fontWeight: 700 }}>{m.new_stock}</span>
                            </div>
                          </td>
                          <td style={styles.td}>
                            <span style={styles.refTag}>{m.reference_no || '—'}</span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.reasonText}>{m.reason || '—'}</div>
                          </td>
                          <td style={styles.td}>
                            <span style={styles.authorTag}>{m.authorized_by_name || 'System'}</span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Movements Pagination */}
            <div style={styles.paginationBar}>
              <span style={styles.paginationText}>
                Showing {movements.length} of {movementsTotal} records
              </span>
              <div style={styles.paginationControls}>
                <button
                  style={styles.pageBtn}
                  disabled={movementsPage === 1}
                  onClick={() => setMovementsPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={16} />
                </button>
                <span style={styles.pageNumber}>Page {movementsPage}</span>
                <button
                  style={styles.pageBtn}
                  disabled={movementsPage * 15 >= movementsTotal}
                  onClick={() => setMovementsPage((p) => p + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT ITEM */}
      {isItemModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                {editingItem ? 'EDIT HOTEL ITEM' : 'ADD NEW HOTEL ITEM'}
              </h2>
              <button style={styles.closeBtn} onClick={() => setIsItemModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveItem} style={styles.modalForm}>
              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Item Name *</label>
                  <input
                    type="text"
                    required
                    style={styles.input}
                    value={itemFormData.name}
                    onChange={(e) => setItemFormData({ ...itemFormData, name: e.target.value })}
                    placeholder="e.g., Royal Mineral Water 1L"
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>SKU (Stock Keeping Unit) *</label>
                  <input
                    type="text"
                    required
                    style={styles.input}
                    value={itemFormData.sku}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, sku: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g., WAT-ROYAL-1L"
                  />
                </div>
              </div>

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Category *</label>
                  <select
                    style={styles.input}
                    value={itemFormData.category_id}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, category_id: e.target.value })
                    }
                    required
                  >
                    <option value="">Select Category</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Measurement Unit *</label>
                  <select
                    style={styles.input}
                    value={itemFormData.unit}
                    onChange={(e) => setItemFormData({ ...itemFormData, unit: e.target.value })}
                  >
                    {UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Purchase / Cost Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    style={styles.input}
                    value={itemFormData.purchase_price}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, purchase_price: e.target.value })
                    }
                    placeholder="0.00"
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Guest Selling Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    style={styles.input}
                    value={itemFormData.selling_price}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, selling_price: e.target.value })
                    }
                    placeholder="0.00"
                  />
                </div>
              </div>

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>
                    {editingItem ? 'Current Stock' : 'Initial Stock Quantity'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={!!editingItem}
                    style={{ ...styles.input, ...(editingItem ? { opacity: 0.6 } : {}) }}
                    value={itemFormData.current_stock}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, current_stock: e.target.value })
                    }
                  />
                  {editingItem && (
                    <span style={styles.formHelp}>
                      Use "Stock Movement" button to adjust stock safely with audit logs.
                    </span>
                  )}
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Minimum Stock Alert Level</label>
                  <input
                    type="number"
                    min="0"
                    style={styles.input}
                    value={itemFormData.min_stock_level}
                    onChange={(e) =>
                      setItemFormData({ ...itemFormData, min_stock_level: e.target.value })
                    }
                  />
                </div>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Description & Notes</label>
                <textarea
                  style={styles.textarea}
                  value={itemFormData.description}
                  onChange={(e) =>
                    setItemFormData({ ...itemFormData, description: e.target.value })
                  }
                  placeholder="Royal brand packaging, guest mini-bar specification..."
                  rows={2}
                />
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={() => setIsItemModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.btnGold}>
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT SERVICE */}
      {isServiceModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                {editingService ? 'EDIT HOTEL SERVICE' : 'ADD NEW HOTEL SERVICE'}
              </h2>
              <button style={styles.closeBtn} onClick={() => setIsServiceModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveService} style={styles.modalForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Service Name *</label>
                <input
                  type="text"
                  required
                  style={styles.input}
                  value={serviceFormData.name}
                  onChange={(e) =>
                    setServiceFormData({ ...serviceFormData, name: e.target.value })
                  }
                  placeholder="e.g., Express Laundry Service"
                />
              </div>

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Base Service Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    style={styles.input}
                    value={serviceFormData.service_price}
                    onChange={(e) =>
                      setServiceFormData({ ...serviceFormData, service_price: e.target.value })
                    }
                    placeholder="500.00"
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Applicable GST Rate *</label>
                  <select
                    style={styles.input}
                    value={serviceFormData.tax_rate}
                    onChange={(e) =>
                      setServiceFormData({ ...serviceFormData, tax_rate: e.target.value })
                    }
                  >
                    {GST_RATES.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Service Description</label>
                <textarea
                  style={styles.textarea}
                  value={serviceFormData.description}
                  onChange={(e) =>
                    setServiceFormData({ ...serviceFormData, description: e.target.value })
                  }
                  placeholder="Same-day laundry wash, press and delivery to room."
                  rows={2}
                />
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={() => setIsServiceModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.btnGold}>
                  {editingService ? 'Save Service' : 'Create Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT CATEGORY */}
      {isCategoryModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                {editingCategory ? 'EDIT CATEGORY' : 'ADD NEW CATEGORY'}
              </h2>
              <button style={styles.closeBtn} onClick={() => setIsCategoryModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} style={styles.modalForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Category Name *</label>
                <input
                  type="text"
                  required
                  style={styles.input}
                  value={categoryFormData.name}
                  onChange={(e) =>
                    setCategoryFormData({ ...categoryFormData, name: e.target.value })
                  }
                  placeholder="e.g., Mini Bar & Beverages"
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Category Description</label>
                <textarea
                  style={styles.textarea}
                  value={categoryFormData.description}
                  onChange={(e) =>
                    setCategoryFormData({ ...categoryFormData, description: e.target.value })
                  }
                  placeholder="Beverages, juices, soft drinks and alcoholic mini-bar supplies."
                  rows={2}
                />
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={() => setIsCategoryModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.btnGold}>
                  {editingCategory ? 'Save Category' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: STOCK OPERATIONS (IN / OUT / ADJUST) */}
      {isStockModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>INVENTORY STOCK MOVEMENT</h2>
              <button style={styles.closeBtn} onClick={() => setIsStockModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            {/* Operation Type Switcher */}
            <div style={styles.opSwitcher}>
              <button
                type="button"
                style={stockOpType === 'in' ? styles.opBtnActive : styles.opBtn}
                onClick={() => setStockOpType('in')}
              >
                <ArrowDownRight size={16} />
                <span>Stock In (Purchase)</span>
              </button>
              <button
                type="button"
                style={stockOpType === 'out' ? styles.opBtnActive : styles.opBtn}
                onClick={() => setStockOpType('out')}
              >
                <ArrowUpRight size={16} />
                <span>Stock Out (Issue / Spoilage)</span>
              </button>
              <button
                type="button"
                style={stockOpType === 'adjust' ? styles.opBtnActive : styles.opBtn}
                onClick={() => setStockOpType('adjust')}
              >
                <SlidersHorizontal size={16} />
                <span>Audit Adjustment</span>
              </button>
            </div>

            <form onSubmit={handleSaveStockOp} style={styles.modalForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Select Item *</label>
                <select
                  style={styles.input}
                  value={stockFormData.item_id}
                  onChange={(e) =>
                    setStockFormData({ ...stockFormData, item_id: e.target.value })
                  }
                  required
                >
                  <option value="">Choose an item...</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.sku}) — In Stock: {i.current_stock} {i.unit}s
                    </option>
                  ))}
                </select>
              </div>

              {stockOpType === 'adjust' && (
                <div style={styles.formGroup}>
                  <label style={styles.label}>Adjustment Direction *</label>
                  <select
                    style={styles.input}
                    value={stockFormData.adjustment_type}
                    onChange={(e) =>
                      setStockFormData({ ...stockFormData, adjustment_type: e.target.value })
                    }
                  >
                    <option value="add">Add to Stock (+ Increase)</option>
                    <option value="subtract">Deduct from Stock (- Decrease)</option>
                  </select>
                </div>
              )}

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Quantity to Move *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    style={styles.input}
                    value={stockFormData.quantity}
                    onChange={(e) =>
                      setStockFormData({ ...stockFormData, quantity: e.target.value })
                    }
                    placeholder="Enter quantity"
                  />
                </div>

                {stockOpType === 'in' && (
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Unit Purchase Price (₹)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      style={styles.input}
                      value={stockFormData.unit_price}
                      onChange={(e) =>
                        setStockFormData({ ...stockFormData, unit_price: e.target.value })
                      }
                      placeholder="Optional cost update"
                    />
                  </div>
                )}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Reference Number / PO / Invoice #</label>
                <input
                  type="text"
                  style={styles.input}
                  value={stockFormData.reference_no}
                  onChange={(e) =>
                    setStockFormData({ ...stockFormData, reference_no: e.target.value })
                  }
                  placeholder="e.g., PO-2026-8812 or VENDOR-INV-441"
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>
                  {stockOpType === 'adjust' ? 'Mandatory Audit Reason *' : 'Reason / Remarks'}
                </label>
                <textarea
                  style={styles.textarea}
                  required={stockOpType === 'adjust'}
                  value={stockFormData.reason}
                  onChange={(e) =>
                    setStockFormData({ ...stockFormData, reason: e.target.value })
                  }
                  placeholder={
                    stockOpType === 'adjust'
                      ? 'e.g., Verified physical count mismatch during month-end audit...'
                      : 'e.g., Received fresh delivery from supplier.'
                  }
                  rows={2}
                />
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={() => setIsStockModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.btnGold}>
                  Execute Stock Operation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CHARGE TO GUEST INVOICE (GUEST BILLING INTEGRATION) */}
      {isBillingModalOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={styles.modalHeader}>
              <div style={styles.modalTitleRow}>
                <ShoppingCart size={22} color="#6B0F2A" />
                <h2 style={styles.modalTitle}>CHARGE TO GUEST INVOICE</h2>
              </div>
              <button style={styles.closeBtn} onClick={() => setIsBillingModalOpen(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleChargeToInvoice} style={styles.modalForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Select Active Guest Invoice *</label>
                <select
                  style={styles.input}
                  required
                  value={billingFormData.invoice_id}
                  onChange={(e) =>
                    setBillingFormData({ ...billingFormData, invoice_id: e.target.value })
                  }
                >
                  <option value="">Select open invoice...</option>
                  {openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — {inv.guest_name} (Room {inv.room_number || 'N/A'}) — Status: {inv.payment_status?.toUpperCase()}
                    </option>
                  ))}
                </select>
                {openInvoices.length === 0 && (
                  <span style={styles.formHelpDanger}>
                    No open/unpaid guest invoices found. Generate or open an invoice first.
                  </span>
                )}
              </div>

              {/* Item or Service Selection */}
              <div style={styles.opSwitcher}>
                <button
                  type="button"
                  style={billingFormData.item_type === 'item' ? styles.opBtnActive : styles.opBtn}
                  onClick={() => handleBillingTypeChange('item')}
                >
                  <Package size={16} />
                  <span>Hotel Item (Inventory Stocked)</span>
                </button>
                <button
                  type="button"
                  style={billingFormData.item_type === 'service' ? styles.opBtnActive : styles.opBtn}
                  onClick={() => handleBillingTypeChange('service')}
                >
                  <Receipt size={16} />
                  <span>Hotel Service (Laundry/Dining/Spa)</span>
                </button>
              </div>

              {billingFormData.item_type === 'item' ? (
                <div style={styles.formGroup}>
                  <label style={styles.label}>Select Item to Bill *</label>
                  <select
                    style={styles.input}
                    required
                    value={billingFormData.item_id}
                    onChange={(e) => handleBillableSelectionChange(e.target.value)}
                  >
                    <option value="">Select hotel item...</option>
                    {billableCatalog.items?.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name} ({it.sku}) — Price: ₹{it.selling_price} (Stock: {it.current_stock})
                      </option>
                    ))}
                  </select>
                  {selectedItemStock !== null && (
                    <span
                      style={
                        selectedItemStock <= 0 ? styles.formHelpDanger : styles.formHelpSuccess
                      }
                    >
                      Available Stock: {selectedItemStock} units
                    </span>
                  )}
                </div>
              ) : (
                <div style={styles.formGroup}>
                  <label style={styles.label}>Select Service to Bill *</label>
                  <select
                    style={styles.input}
                    required
                    value={billingFormData.service_id}
                    onChange={(e) => handleBillableSelectionChange(e.target.value)}
                  >
                    <option value="">Select hotel service...</option>
                    {billableCatalog.services?.map((sv) => (
                      <option key={sv.id} value={sv.id}>
                        {sv.name} — Base Price: ₹{sv.service_price} (+{sv.tax_rate}% GST)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={styles.formRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    style={styles.input}
                    value={billingFormData.quantity}
                    onChange={(e) =>
                      setBillingFormData({ ...billingFormData, quantity: e.target.value })
                    }
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>Unit Price (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    style={styles.input}
                    value={billingFormData.unit_price}
                    onChange={(e) =>
                      setBillingFormData({ ...billingFormData, unit_price: e.target.value })
                    }
                  />
                </div>

                <div style={styles.formGroup}>
                  <label style={styles.label}>GST Rate %</label>
                  <select
                    style={styles.input}
                    value={billingFormData.tax_rate}
                    onChange={(e) =>
                      setBillingFormData({ ...billingFormData, tax_rate: e.target.value })
                    }
                  >
                    {GST_RATES.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Real-time Calculation Summary Box */}
              <div style={styles.calculationBox}>
                <div style={styles.calcRow}>
                  <span style={styles.calcLabel}>Subtotal:</span>
                  <span style={styles.calcValue}>₹{billingCalculations.subtotal.toFixed(2)}</span>
                </div>
                <div style={styles.calcRow}>
                  <span style={styles.calcLabel}>
                    GST Amount ({billingFormData.tax_rate}%):
                  </span>
                  <span style={styles.calcValue}>₹{billingCalculations.tax.toFixed(2)}</span>
                </div>
                <div style={styles.calcTotalRow}>
                  <span style={styles.calcTotalLabel}>Total To Be Billed:</span>
                  <span style={styles.calcTotalValue}>₹{billingCalculations.total.toFixed(2)}</span>
                </div>
              </div>

              <div style={styles.modalActions}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={() => setIsBillingModalOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={styles.btnGold}
                  disabled={openInvoices.length === 0}
                >
                  Confirm & Charge to Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const styles = {
  pageContainer: {
    padding: '24px',
    backgroundColor: '#FAF7F2',
    minHeight: '100vh',
    color: '#231419',
    fontFamily: "'Inter', sans-serif",
  },
  toast: {
    position: 'fixed',
    top: '24px',
    right: '24px',
    padding: '12px 20px',
    borderRadius: '8px',
    color: '#ffffff',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    zIndex: 9999,
    boxShadow: '0 8px 24px rgba(107, 15, 42, 0.25)',
    fontWeight: '500',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
    flexWrap: 'wrap',
    gap: '16px',
    background: 'linear-gradient(135deg, #7B1130 0%, #6B0F2A 55%, #4A091B 100%)',
    borderRadius: '14px',
    padding: '22px 26px',
    border: '1px solid rgba(107, 15, 42, 0.3)',
    boxShadow: '0 10px 28px rgba(107, 15, 42, 0.16)',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  title: {
    fontSize: '24px',
    fontWeight: '700',
    color: '#FAF7F2',
    margin: 0,
    letterSpacing: '0.04em',
  },
  subtitle: {
    color: 'rgba(243, 229, 208, 0.85)',
    fontSize: '13px',
    marginTop: '4px',
  },
  headerActions: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap',
  },
  btnHeroSecondary: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: 'rgba(250, 247, 242, 0.12)',
    color: '#FAF7F2',
    border: '1px solid rgba(243, 229, 208, 0.35)',
    padding: '8px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  btnHeroPrimary: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'linear-gradient(135deg, #FFFFFF 0%, #F3E5D0 100%)',
    color: '#6B0F2A',
    border: '1px solid rgba(255, 255, 255, 0.85)',
    padding: '8px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(35, 20, 25, 0.18)',
  },
  btnHeroGold: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'linear-gradient(135deg, #FFFDF9 0%, #F3E5D0 100%)',
    color: '#6B0F2A',
    border: '1px solid #F3E5D0',
    padding: '8px 16px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(35, 20, 25, 0.2)',
  },
  tabsContainer: {
    display: 'flex',
    gap: '8px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.16)',
    paddingBottom: '12px',
    marginBottom: '24px',
    overflowX: 'auto',
  },
  tab: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: '6px',
    backgroundColor: '#FFFFFF',
    color: '#6E5860',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '500',
    transition: 'all 0.2s ease',
  },
  tabActive: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 16px',
    borderRadius: '6px',
    backgroundColor: '#6B0F2A',
    color: '#FAF7F2',
    border: '1px solid #6B0F2A',
    cursor: 'pointer',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 4px 12px rgba(107, 15, 42, 0.18)',
  },
  tabContent: {
    display: 'flex',
    flexDirection: 'column',
    gap: '24px',
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: '10px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
    boxShadow: '0 4px 16px rgba(107, 15, 42, 0.05)',
    overflow: 'hidden',
  },
  sectionHeader: {
    padding: '16px 20px',
    backgroundColor: '#FAF7F2',
    borderBottom: '1px solid rgba(107, 15, 42, 0.12)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  sectionTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: 0,
    letterSpacing: '0.03em',
  },
  tabTitleBox: {
    display: 'flex',
    flexDirection: 'column',
  },
  filterBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '14px',
    backgroundColor: '#FFFFFF',
    padding: '14px 18px',
    borderRadius: '8px',
    border: '1px solid rgba(107, 15, 42, 0.16)',
  },
  searchWrapper: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '6px',
    padding: '6px 12px',
    flex: '1 1 260px',
    maxWidth: '400px',
  },
  searchInput: {
    background: 'none',
    border: 'none',
    outline: 'none',
    color: '#231419',
    fontSize: '13px',
    width: '100%',
  },
  clearBtn: {
    background: 'none',
    border: 'none',
    color: '#6E5860',
    cursor: 'pointer',
    padding: 0,
  },
  filterGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap',
  },
  selectInput: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    color: '#231419',
    padding: '7px 12px',
    fontSize: '13px',
    outline: 'none',
    cursor: 'pointer',
  },
  tableResponsive: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  th: {
    padding: '12px 18px',
    backgroundColor: '#FAF7F2',
    color: '#6B0F2A',
    fontSize: '11px',
    fontWeight: '700',
    letterSpacing: '0.05em',
    borderBottom: '1px solid rgba(107, 15, 42, 0.16)',
    whiteSpace: 'nowrap',
  },
  tr: {
    borderBottom: '1px solid rgba(107, 15, 42, 0.08)',
    transition: 'background-color 0.15s ease',
  },
  td: {
    padding: '12px 18px',
    fontSize: '13px',
    color: '#3D2830',
    verticalAlign: 'middle',
  },
  emptyTd: {
    padding: '36px 18px',
    textAlign: 'center',
    color: '#6E5860',
    fontSize: '14px',
  },
  emptyState: {
    padding: '36px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '10px',
  },
  emptyText: {
    color: '#6E5860',
    fontSize: '14px',
    margin: 0,
  },
  itemName: {
    fontWeight: '600',
    color: '#231419',
  },
  itemSku: {
    fontSize: '11px',
    color: '#6E5860',
    fontFamily: 'monospace',
    marginTop: '2px',
  },
  itemDesc: {
    fontSize: '11px',
    color: '#6E5860',
    marginTop: '2px',
  },
  skuTag: {
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    color: '#6B0F2A',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    padding: '2px 8px',
    borderRadius: '4px',
    fontSize: '11px',
    fontFamily: 'monospace',
  },
  categoryBadge: {
    backgroundColor: 'rgba(29, 78, 216, 0.08)',
    color: '#1D4ED8',
    border: '1px solid rgba(29, 78, 216, 0.25)',
    padding: '3px 8px',
    borderRadius: '4px',
    fontSize: '11px',
  },
  categoryCountBadge: {
    backgroundColor: 'rgba(109, 40, 217, 0.08)',
    color: '#6D28D9',
    border: '1px solid rgba(109, 40, 217, 0.25)',
    padding: '3px 8px',
    borderRadius: '4px',
    fontSize: '11px',
  },
  goldText: {
    color: '#6B0F2A',
    fontWeight: '600',
  },
  stockCol: {
    display: 'flex',
    flexDirection: 'column',
  },
  stockNormal: {
    color: '#15803D',
    fontWeight: '700',
  },
  stockLow: {
    color: '#B45309',
    fontWeight: '700',
  },
  stockZero: {
    color: '#B91C1C',
    fontWeight: '700',
  },
  minStockText: {
    fontSize: '10px',
    color: '#6E5860',
  },
  deficitBadge: {
    backgroundColor: 'rgba(185, 28, 28, 0.10)',
    color: '#B91C1C',
    border: '1px solid rgba(185, 28, 28, 0.28)',
    padding: '2px 6px',
    borderRadius: '4px',
    fontSize: '11px',
    fontWeight: '600',
  },
  taxBadge: {
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    color: '#6B0F2A',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    padding: '2px 6px',
    borderRadius: '4px',
    fontSize: '11px',
  },
  badgeSuccess: {
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    color: '#15803D',
    border: '1px solid rgba(21, 128, 61, 0.28)',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '10px',
    fontWeight: '600',
  },
  badgeInactive: {
    backgroundColor: 'rgba(110, 88, 96, 0.10)',
    color: '#6E5860',
    border: '1px solid rgba(110, 88, 96, 0.25)',
    padding: '2px 8px',
    borderRadius: '12px',
    fontSize: '10px',
    fontWeight: '600',
  },
  badgeDanger: {
    backgroundColor: 'rgba(185, 28, 28, 0.10)',
    color: '#B91C1C',
    border: '1px solid rgba(185, 28, 28, 0.28)',
    padding: '3px 10px',
    borderRadius: '12px',
    fontSize: '11px',
    fontWeight: '600',
  },
  actionRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  iconBtn: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    borderRadius: '4px',
    padding: '6px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.15s ease',
  },
  paginationBar: {
    padding: '12px 18px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTop: '1px solid rgba(107, 15, 42, 0.12)',
    backgroundColor: '#FAF7F2',
  },
  paginationText: {
    color: '#6E5860',
    fontSize: '12px',
  },
  paginationControls: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  pageBtn: {
    backgroundColor: '#FFFFFF',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    color: '#6B0F2A',
    borderRadius: '4px',
    padding: '4px 8px',
    cursor: 'pointer',
  },
  pageNumber: {
    color: '#6B0F2A',
    fontSize: '12px',
    fontWeight: '600',
  },
  dateText: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#231419',
  },
  timeText: {
    fontSize: '11px',
    color: '#6E5860',
  },
  movementBadge: {
    padding: '3px 8px',
    borderRadius: '4px',
    fontSize: '10px',
    fontWeight: '700',
    letterSpacing: '0.04em',
    display: 'inline-block',
  },
  badgeAdd: {
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    color: '#15803D',
    border: '1px solid rgba(21, 128, 61, 0.28)',
  },
  badgeSub: {
    backgroundColor: 'rgba(185, 28, 28, 0.10)',
    color: '#B91C1C',
    border: '1px solid rgba(185, 28, 28, 0.28)',
  },
  qtyTextAdd: {
    color: '#15803D',
    fontWeight: '700',
  },
  qtyTextSub: {
    color: '#B91C1C',
    fontWeight: '700',
  },
  stockProgression: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    fontSize: '12px',
    fontFamily: 'monospace',
  },
  arrowGold: {
    color: '#6B0F2A',
  },
  refTag: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.14)',
    padding: '2px 6px',
    borderRadius: '4px',
    fontSize: '11px',
    color: '#6E5860',
    fontFamily: 'monospace',
  },
  reasonText: {
    fontSize: '12px',
    color: '#3D2830',
    maxWidth: '220px',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  authorTag: {
    fontSize: '11px',
    color: '#6B0F2A',
  },
  // Buttons
  btnPrimary: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    color: '#FAF7F2',
    border: '1px solid #6B0F2A',
    padding: '8px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'all 0.2s ease',
  },
  btnSecondary: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#FAF7F2',
    color: '#4A353D',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    padding: '8px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '500',
    cursor: 'pointer',
  },
  btnGold: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'linear-gradient(135deg, #831434 0%, #6B0F2A 100%)',
    color: '#FAF7F2',
    border: '1px solid #6B0F2A',
    padding: '8px 16px',
    borderRadius: '6px',
    fontSize: '13px',
    fontWeight: '700',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(107, 15, 42, 0.22)',
  },
  btnSmallGold: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    backgroundColor: 'rgba(107, 15, 42, 0.08)',
    color: '#6B0F2A',
    border: '1px solid rgba(107, 15, 42, 0.25)',
    padding: '5px 10px',
    borderRadius: '4px',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  // Modals
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(35, 20, 25, 0.55)',
    backdropFilter: 'blur(5px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '20px',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: '12px',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    width: '100%',
    maxWidth: '560px',
    boxShadow: '0 24px 48px rgba(35, 20, 25, 0.25)',
    overflow: 'hidden',
  },
  modalHeader: {
    padding: '18px 24px',
    borderBottom: '1px solid rgba(107, 15, 42, 0.14)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FAF7F2',
  },
  modalTitleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  modalTitle: {
    fontSize: '17px',
    fontWeight: '700',
    color: '#6B0F2A',
    margin: 0,
    letterSpacing: '0.04em',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    color: '#6E5860',
    cursor: 'pointer',
  },
  modalForm: {
    padding: '20px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '14px',
    maxHeight: '75vh',
    overflowY: 'auto',
  },
  formRow: {
    display: 'flex',
    gap: '14px',
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    flex: 1,
  },
  label: {
    fontSize: '12px',
    fontWeight: '600',
    color: '#6B0F2A',
    letterSpacing: '0.02em',
  },
  input: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    color: '#231419',
    padding: '9px 12px',
    fontSize: '13px',
    outline: 'none',
  },
  textarea: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.22)',
    borderRadius: '6px',
    color: '#231419',
    padding: '9px 12px',
    fontSize: '13px',
    outline: 'none',
    resize: 'vertical',
    fontFamily: 'inherit',
  },
  formHelp: {
    fontSize: '11px',
    color: '#6E5860',
  },
  formHelpSuccess: {
    fontSize: '11px',
    color: '#15803D',
    fontWeight: '500',
  },
  formHelpDanger: {
    fontSize: '11px',
    color: '#B91C1C',
    fontWeight: '500',
  },
  opSwitcher: {
    display: 'flex',
    gap: '8px',
    marginBottom: '6px',
    padding: '12px 24px 0 24px',
  },
  opBtn: {
    flex: 1,
    padding: '8px',
    fontSize: '12px',
    borderRadius: '6px',
    backgroundColor: '#FAF7F2',
    color: '#6E5860',
    border: '1px solid rgba(107, 15, 42, 0.18)',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
  },
  opBtnActive: {
    flex: 1,
    padding: '8px',
    fontSize: '12px',
    borderRadius: '6px',
    backgroundColor: 'rgba(107, 15, 42, 0.10)',
    color: '#6B0F2A',
    border: '1px solid #6B0F2A',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    fontWeight: '600',
  },
  calculationBox: {
    backgroundColor: '#FAF7F2',
    border: '1px solid rgba(107, 15, 42, 0.2)',
    borderRadius: '8px',
    padding: '12px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    marginTop: '6px',
  },
  calcRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '13px',
    color: '#6E5860',
  },
  calcLabel: {},
  calcValue: {
    color: '#231419',
    fontWeight: '600',
  },
  calcTotalRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '15px',
    borderTop: '1px solid rgba(107, 15, 42, 0.15)',
    paddingTop: '8px',
  },
  calcTotalLabel: {
    color: '#6B0F2A',
    fontWeight: '700',
  },
  calcTotalValue: {
    color: '#6B0F2A',
    fontWeight: '700',
  },
  modalActions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px',
    marginTop: '10px',
  },
}
