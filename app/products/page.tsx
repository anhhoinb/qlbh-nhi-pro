"use client";

import {
  useEffect,
  useState,
  useRef,
} from "react";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
  query,
  where,
  orderBy,
} from "firebase/firestore";

import {
  db
} from "@/lib/firebase";
import { useToast } from "@/components/ToastProvider";

type InventoryMovement = {
  id: string;
  productId?: string;
  productName?: string;
  productCode?: string;
  type?: string;
  direction?: "in" | "out";
  quantity?: number;
  stockBefore?: number;
  stockAfter?: number;
  orderId?: string;
  orderCode?: string;
  reason?: string;
  note?: string;
  customerName?: string;
  createdBy?: string;
  createdByName?: string;
  createdAt?: any;
};

type ProductActionIconProps = { kind: "edit" | "copy" | "delete" };

function ProductActionIcon({ kind }: ProductActionIconProps) {
  const paths = {
    edit: <><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.8 1.8-.06-.06A1.7 1.7 0 0 0 16.06 18a1.7 1.7 0 0 0-1.06 1.56V20h-2.5v-.44A1.7 1.7 0 0 0 11.44 18a1.7 1.7 0 0 0-1.88.34l-.06.06-1.8-1.8.06-.06A1.7 1.7 0 0 0 8.1 14.66 1.7 1.7 0 0 0 6.54 13.6H6.1v-2.5h.44A1.7 1.7 0 0 0 8.1 10.04a1.7 1.7 0 0 0-.34-1.88L7.7 8.1l1.8-1.8.06.06a1.7 1.7 0 0 0 1.88.34A1.7 1.7 0 0 0 12.5 5.14V4.7H15v.44a1.7 1.7 0 0 0 1.06 1.56 1.7 1.7 0 0 0 1.88-.34L18 6.3l1.8 1.8-.06.06a1.7 1.7 0 0 0-.34 1.88 1.7 1.7 0 0 0 1.56 1.06h.44v2.5h-.44A1.7 1.7 0 0 0 19.4 15Z" transform="translate(-1.75 -0.35) scale(.97)"/></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
    delete: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></>,
  };
  return <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[kind]}</svg>;
}

export default function ProductsPage() {
  const toast = useToast();
  const unitOptions = [
    "Cái",
    "Mét",
    "Chiếc",
    "Bộ",
    "KG",
    "Gram",
    "Cuộn",
    "Gói",
    "Túi",
    "Bịch",
    "Bao",
    "Viên",
  ];

  const filterUnitOptions = (keyword: string) => {
    const normalized = keyword.trim().toLowerCase();

    if (!normalized) return unitOptions;

    return unitOptions.filter((item) =>
      item.toLowerCase().startsWith(normalized)
    );
  };

  // ADD PRODUCT
  const [name, setName] = useState(""); // tương thích
  const [mainName, setMainName] = useState("");
  const [shortName, setShortName] = useState("");
  const [productCode, setProductCode] = useState("");
  const [productLocation, setProductLocation] = useState("");
  const [price, setPrice] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [importPrice, setImportPrice] = useState("");
  const [capitalPrice, setCapitalPrice] = useState("");
  const [stock, setStock] = useState("");
  const [unit, setUnit] = useState("");
  const [tax, setTax] = useState("");
  const [showUnitDropdown, setShowUnitDropdown] = useState(false);
  const [showEditUnitDropdown, setShowEditUnitDropdown] = useState(false);

  // SHOW / HIDE ADD FORM
  const [showAddForm, setShowAddForm] = useState(false);

  // SEARCH + PAGINATION
  const [search, setSearch] = useState("");
  const [costFilter, setCostFilter] = useState("all");
  const [vatFilter, setVatFilter] = useState("all");
  const [costFrom, setCostFrom] = useState("");
  const [costTo, setCostTo] = useState("");
  const [showCostRange, setShowCostRange] = useState(false);
  const costFilterRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!costFilterRef.current?.contains(event.target as Node)) setShowCostRange(false);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setShowCostRange(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, []);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);
  // Sắp xếp tồn kho tạm thời; tải lại trang sẽ trở về thứ tự mặc định.
  const [stockSort, setStockSort] = useState<"desc" | "asc" | null>(null);
  const toggleStockSort = () => {
    setStockSort((previous) => previous === "desc" ? "asc" : "desc");
    setCurrentPage(1);
  };

  // DATA
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showBulkStock, setShowBulkStock] = useState(false);
  const [showBarcodeSetup, setShowBarcodeSetup] = useState(false);
  const [barcodeShowCode, setBarcodeShowCode] = useState(true);
  const [barcodeShowPrice, setBarcodeShowPrice] = useState(false);
  const [barcodeRows, setBarcodeRows] = useState<{ id: string; code: string; name: string; quantity: number; price: number }[]>([]);
  const openBarcodeSetup = () => {
    setBarcodeRows(selectedProducts.map((p: any) => ({
      id: String(p.id),
      code: String(p.product_code || ''),
      name: String(p.short_name || p.main_name || p.name || ''),
      quantity: 1,
      price: Number(p.price || 0),
    })));
    setShowBarcodeSetup(true);
  };



  // Sửa nhanh vị trí sản phẩm ngay trong danh sách
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [locationDraft, setLocationDraft] = useState("");
  const [savingLocation, setSavingLocation] = useState(false);

  const startEditLocation = (item: any) => {
    setEditingLocationId(item.id);
    setLocationDraft(String(item.product_location || ""));
  };

  const saveQuickLocation = async (item: any) => {
    if (savingLocation) return;
    const nextLocation = locationDraft.trim();
    if (nextLocation === String(item.product_location || "").trim()) {
      setEditingLocationId(null);
      return;
    }
    setSavingLocation(true);
    try {
      await updateDoc(doc(db, "products", item.id), {
        product_location: nextLocation,
      });
      setProducts((previous) => previous.map((product) =>
        product.id === item.id
          ? { ...product, product_location: nextLocation }
          : product
      ));
      setEditingLocationId(null);
      toast.success("Đã cập nhật vị trí sản phẩm");
    } catch (error) {
      console.error("Không cập nhật được vị trí sản phẩm", error);
      toast.error("Không cập nhật được vị trí sản phẩm");
    } finally {
      setSavingLocation(false);
    }
  };


  const [imagePreview, setImagePreview] =
  useState("");

  const [imageFile, setImageFile] =
  useState<File | null>(null);

  // IMPORT FILE
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // EDIT MODAL
  const [editingProduct, setEditingProduct] = useState<any>(null);

  const [showStockHistory, setShowStockHistory] = useState(false);
  const [stockHistory, setStockHistory] = useState<InventoryMovement[]>([]);
  const [loadingStockHistory, setLoadingStockHistory] = useState(false);

  const [showColumnSettings, setShowColumnSettings] =
  useState(false);

  const columnPopupRef =
  useRef<HTMLDivElement | null>(null);

  const columnButtonRef =
  useRef<HTMLButtonElement | null>(null);

  const columnSettingsLoadedRef =
  useRef(false);

  const [columnPopupPosition, setColumnPopupPosition] =
  useState({
    top: 0,
    left: 0,
  });

  // CLOSE POPUPS WITH ESC
  useEffect(() => {
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;

      if (showStockHistory) {
        setShowStockHistory(false);
        return;
      }

      if (editingProduct) {
        setEditingProduct(null);
        setShowStockHistory(false);
        setStockHistory([]);
        return;
      }

      if (showAddForm) {
        setShowAddForm(false);
        return;
      }

      if (showColumnSettings) {
        setShowColumnSettings(false);
      }
    };

    document.addEventListener("keydown", handleEscapeKey);

    return () => {
      document.removeEventListener("keydown", handleEscapeKey);
    };
  }, [
    showStockHistory,
    editingProduct,
    showAddForm,
    showColumnSettings,
  ]);

  useEffect(() => {
  const handleClickOutside = (
    event: MouseEvent
  ) => {
    if (
      columnPopupRef.current &&
      !columnPopupRef.current.contains(
        event.target as Node
      ) &&
      columnButtonRef.current &&
      !columnButtonRef.current.contains(
        event.target as Node
      )
    ) {
      setShowColumnSettings(false);
    }
  };

  document.addEventListener(
    "mousedown",
    handleClickOutside
  );

  return () => {
    document.removeEventListener(
      "mousedown",
      handleClickOutside
    );
  };
}, []);

const defaultVisibleColumns = {
  importPrice: true,
  capitalPrice: true,
  stock: true,
  vat: true,
  actions: true,
};

const [visibleColumns, setVisibleColumns] =
  useState(defaultVisibleColumns);

const [draftVisibleColumns, setDraftVisibleColumns] =
  useState(defaultVisibleColumns);

useEffect(() => {
  try {
    const savedColumns =
      localStorage.getItem("products_visible_columns");

    if (savedColumns) {
      const parsedColumns =
        JSON.parse(savedColumns);

      const nextColumns = {
        ...defaultVisibleColumns,
        ...parsedColumns,
      };

      setVisibleColumns(nextColumns);
      setDraftVisibleColumns(nextColumns);
    }
  } catch (error) {
    console.log(
      "Không đọc được cài đặt cột sản phẩm",
      error
    );
  } finally {
    columnSettingsLoadedRef.current = true;
  }
}, []);

const saveVisibleColumns = () => {
  setVisibleColumns(draftVisibleColumns);

  localStorage.setItem(
    "products_visible_columns",
    JSON.stringify(draftVisibleColumns)
  );

  setShowColumnSettings(false);
};

const [canViewCostPrice, setCanViewCostPrice] =
  useState(false);

  const [canDeleteProduct, setCanDeleteProduct] =
  useState(false);

  const [canEditProduct, setCanEditProduct] =
  useState(false);

  const handleImageChange = (
  e: React.ChangeEvent<HTMLInputElement>
) => {

  const file =
  e.target.files?.[0];

if (!file) return;

setImageFile(file);

const reader =
  new FileReader();

reader.onloadend = () => {
  setImagePreview(
    reader.result as string
  );
};

reader.readAsDataURL(file);

};
  const [editName, setEditName] = useState(""); // tương thích
  const [editMainName, setEditMainName] = useState("");
  const [editShortName, setEditShortName] = useState("");
  const [editProductCode, setEditProductCode] = useState("");
  const [editProductLocation, setEditProductLocation] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editMinPrice, setEditMinPrice] = useState("");
  const [editImportPrice, setEditImportPrice] = useState("");
  const [editCapitalPrice, setEditCapitalPrice] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [editTax, setEditTax] = useState("");

  // FORMAT MONEY
  const formatMoney = (value: any) => {
    return Number(value || 0).toLocaleString("vi-VN") + "đ";
  };

  // FORMAT MONEY INPUT: 5000 -> 5.000
  const formatMoneyInput = (value: string) => {
    const digits = String(value || "").replace(/\D/g, "");

    if (!digits) return "";

    return Number(digits).toLocaleString("vi-VN");
  };

  const getRawMoneyInput = (value: string) => {
    return String(value || "").replace(/\D/g, "");
  };

  const normalizeProductName = (value: any) => {
    return String(value || "")
      .normalize("NFKC")
      .trim()
      .replace(/\s+/g, " ")
      .toLocaleLowerCase("vi-VN");
  };

  const getProductNameKeys = (item: any) => {
    return [
      item?.name,
      item?.main_name,
      item?.short_name,
    ]
      .map(normalizeProductName)
      .filter(Boolean);
  };

  const hasDuplicateProductName = (
    list: any[],
    value: string,
    excludeId?: string
  ) => {
    const normalized = normalizeProductName(value);

    if (!normalized) return false;

    return list.some((item: any) => {
      if (excludeId && item.id === excludeId) {
        return false;
      }

      return getProductNameKeys(item).includes(
        normalized
      );
    });
  };
  const generateProductCode = () => {
  let max = 0;

  products.forEach((item: any) => {
    const code = String(item.product_code || "");

    const match = code.match(/^A(\d+)$/i);

    if (match) {
      const number = Number(match[1]);

      if (number > max) {
        max = number;
      }
    }
  });

  return `A${max + 1}`;
};

  // LOAD PRODUCTS
  const loadProducts = async () => {
    try {
      const querySnapshot = await getDocs(
        collection(db, "products")
      );

      const data: any[] = [];

      querySnapshot.forEach((docItem) => {
        data.push({
          id: docItem.id,
          ...docItem.data(),
        });
      });

      data.sort((a: any, b: any) => {
  const timeA = a.createdAt?.seconds || 0;
  const timeB = b.createdAt?.seconds || 0;

  return timeB - timeA;
});

      setProducts(data);
      setSelectedProductIds((old) => old.filter((id) => data.some((p) => p.id === id)));
    } catch (error) {
      console.log(error);

      toast.error("Không tải được sản phẩm");
    }

    setLoading(false);
  };

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem("currentUserInfo") || "{}"
      );

      const normalizedRole = String(
        user.role || ""
      )
        .trim()
        .toLowerCase();

      const isAdmin =
        normalizedRole === "admin" ||
        user.permissions?.admin === true;

      const canView =
        isAdmin ||
        user.viewCostPrice === true ||
        user.permissions?.viewCostPrice === true;

      const canDelete =
        isAdmin ||
        user.deleteProduct === true ||
        user.permissions?.deleteProduct === true;

      const canEdit =
        isAdmin ||
        user.editProduct === true ||
        user.permissions?.editProduct === true;

      setCanViewCostPrice(canView);
      setCanDeleteProduct(canDelete);
      setCanEditProduct(canEdit);
    } catch (error) {
      console.log(
        "Không đọc được quyền người dùng",
        error
      );

      setCanViewCostPrice(false);
      setCanDeleteProduct(false);
      setCanEditProduct(false);
    }
  }, []);
  // ADD PRODUCT
  const addProduct = async () => {
    try {
      if (!mainName || !productCode || !price) {
  toast.error("Nhập đầy đủ thông tin bắt buộc");
  return;
}

const normalizedCode = productCode.trim().toLowerCase();

// Đọc lại dữ liệu trực tiếp từ Firestore trước khi lưu
// để không phụ thuộc vào danh sách products đang cache trên trình duyệt.
const latestProductsSnapshot = await getDocs(
  collection(db, "products")
);

const latestProducts = latestProductsSnapshot.docs.map(
  (docItem) => ({
    id: docItem.id,
    ...docItem.data(),
  })
);

if (
  hasDuplicateProductName(
    latestProducts,
    mainName
  )
) {
  toast.error(
    `Tên sản phẩm "${mainName.trim()}" đã tồn tại`
  );
  return;
}

const duplicateCode = latestProducts.find(
  (item: any) =>
    String(item.product_code || "")
      .trim()
      .toLowerCase() === normalizedCode
);

if (duplicateCode) {
  toast.error("Mã sản phẩm đã tồn tại");
  return;
}

      await addDoc(collection(db, "products"), {
        name: mainName.trim(),
        main_name: mainName.trim(),
        short_name:
  shortName.trim() ||
  mainName.trim(),
        imageUrl: imagePreview,
        product_code: productCode.trim(),
        product_location: productLocation.trim(),

        price: Number(price || 0),
        ...(minPrice !== "" ? { min_price: Number(minPrice) } : {}),
        import_price: Number(importPrice || 0),
        capital_price: Number(
  capitalPrice || 0
),

        stock: Number(stock || 0),
        unit: unit.trim() || "cái",
        tax: Number(tax || 0),

        createdAt: new Date(),
      });

      toast.success("Thêm sản phẩm thành công");

      setName("");
      setMainName("");
      setShortName("");
      setProductCode("");
      setProductLocation("");
      setPrice("");
      setMinPrice("");
      setImportPrice("");
      setCapitalPrice("");
      setStock("");
      setUnit("");
      setTax("");
      setImagePreview("");
      setShowAddForm(false);
      setCurrentPage(1);

      loadProducts();
    } catch (error) {
      console.log(error);

      toast.error("Không thể thêm sản phẩm");
    }
  };

  const formatHistoryDate = (value: any) => {
    if (!value) return "---";

    const date =
      typeof value?.toDate === "function"
        ? value.toDate()
        : value?.seconds
        ? new Date(value.seconds * 1000)
        : new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "---";
    }

    return date.toLocaleString("vi-VN");
  };

  const getMovementLabel = (movement: InventoryMovement) => {
    if (movement.type === "sale") return "Bán hàng";
    if (movement.type === "return") return "Hoàn kho";
    if (movement.type === "import") return "Nhập kho";
    if (movement.type === "adjustment") return "Điều chỉnh kho";
    if (movement.type === "inventory_check") return "Kiểm kho";

    return movement.reason || "Biến động kho";
  };

  const loadStockHistory = async (productId: string) => {
    try {
      setLoadingStockHistory(true);
      setStockHistory([]);

      let snapshot;

      try {
        snapshot = await getDocs(
          query(
            collection(db, "inventory_movements"),
            where("productId", "==", productId),
            orderBy("createdAt", "desc")
          )
        );
      } catch (error) {
        console.warn(
          "Không thể sắp xếp lịch sử theo createdAt, đang tải theo truy vấn cơ bản:",
          error
        );

        snapshot = await getDocs(
          query(
            collection(db, "inventory_movements"),
            where("productId", "==", productId)
          )
        );
      }

      const data = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      })) as InventoryMovement[];

      data.sort((a, b) => {
        const getTime = (value: any) => {
          if (!value) return 0;

          if (typeof value?.toDate === "function") {
            return value.toDate().getTime();
          }

          if (value?.seconds) {
            return value.seconds * 1000;
          }

          const date = new Date(value);
          return Number.isNaN(date.getTime()) ? 0 : date.getTime();
        };

        return getTime(b.createdAt) - getTime(a.createdAt);
      });

      setStockHistory(data);
    } catch (error) {
      console.error(error);
      toast.error("Không tải được lịch sử kho của sản phẩm");
    } finally {
      setLoadingStockHistory(false);
    }
  };

  const openStockHistory = async () => {
    if (!editingProduct?.id) return;

    setShowStockHistory(true);
    await loadStockHistory(editingProduct.id);
  };

  // OPEN EDIT MODAL
  const openEditModal = (item: any) => {
    if (!canEditProduct) {
      toast.error("Bạn không có quyền sửa sản phẩm");
      return;
    }

    setEditingProduct(item);
    setShowStockHistory(false);
    setStockHistory([]);
    setImagePreview(item.imageUrl || "");

    setEditName(item.name || "");
    setEditMainName(item.main_name || item.name || "");
    setEditShortName(item.short_name || "");
    setEditProductCode(item.product_code || "");
    setEditProductLocation(item.product_location || "");
    setEditPrice(String(item.price || 0));
    setEditMinPrice(item.min_price == null ? "" : String(item.min_price));
    setEditImportPrice(String(item.import_price || 0));
    setEditCapitalPrice(String(item.capital_price || 0));
    setEditStock(String(item.stock || 0));

    setEditUnit(
      typeof item.unit === "string"
        ? item.unit
        : item.unit?.name || "cái"
    );

    setEditTax(String(item.tax || 0));
  };

  // SAVE EDIT
  const saveEditProduct = async () => {
  if (!editingProduct) return;

  if (!canEditProduct) {
    toast.error("Bạn không có quyền sửa sản phẩm");
    return;
  }

  try {

    const latestProductsSnapshot = await getDocs(
      collection(db, "products")
    );

    const latestProducts =
      latestProductsSnapshot.docs.map(
        (docItem) => ({
          id: docItem.id,
          ...docItem.data(),
        })
      );

    // Chỉ kiểm tra trùng tên khi người dùng thực sự đổi tên chính.
    const originalMainName = String(
      editingProduct.main_name || editingProduct.name || ""
    );
    const mainNameChanged =
      normalizeProductName(editMainName) !==
      normalizeProductName(originalMainName);

    if (
      mainNameChanged &&
      hasDuplicateProductName(
        latestProducts,
        editMainName,
        editingProduct.id
      )
    ) {
      toast.error(`Tên sản phẩm "${editMainName.trim()}" đã tồn tại`);
      return;
    }

    // Không chặn chỉnh tồn kho vì mã đã tồn tại từ trước.
    const normalizedCode = String(editProductCode || "")
      .trim()
      .toUpperCase();
    const originalCode = String(editingProduct.product_code || "")
      .trim()
      .toUpperCase();

    if (normalizedCode !== originalCode) {
      const duplicateCode = latestProducts.find(
        (item: any) =>
          item.id !== editingProduct.id &&
          String(item.product_code || "")
            .trim()
            .toUpperCase() === normalizedCode
      );

      if (duplicateCode) {
        toast.error(`Mã sản phẩm "${editProductCode}" đã tồn tại`);
        return;
      }
    }

    await updateDoc(
      doc(
        db,
        "products",
        editingProduct.id
      ),
      {
        name: editMainName.trim(),
        main_name: editMainName.trim(),
        short_name:
  editShortName.trim() ||
  editMainName.trim(),
        product_code:
          editProductCode.trim(),
        product_location:
          editProductLocation.trim(),

        price: Number(
          editPrice || 0
        ),
        min_price: editMinPrice === "" ? null : Number(editMinPrice),
        import_price: Number(
          editImportPrice || 0
        ),
        capital_price: Number(
          editCapitalPrice || 0
        ),

        stock: Number(
          editStock || 0
        ),
        unit:
          editUnit.trim() || "cái",
        tax: Number(
          editTax || 0
        ),
      }
    );

    toast.success("Cập nhật sản phẩm thành công");

    setEditingProduct(null);

    loadProducts();

  } catch (error) {

    console.log(error);

    toast.error("Cập nhật thất bại");
  }
};

  // COPY PRODUCT
  const copyProduct = (item: any) => {
    const copiedMainName = String(
      item.main_name || item.name || ""
    ).trim();

    setName(
      copiedMainName ? `${copiedMainName} - Bản sao` : ""
    );
    setMainName(
      copiedMainName ? `${copiedMainName} - Bản sao` : ""
    );
    setShortName(item.short_name || "");
    setProductCode(generateProductCode());
    setProductLocation(item.product_location || "");
    setPrice(String(item.price || 0));
    setMinPrice(item.min_price == null ? "" : String(item.min_price));
    setImportPrice(String(item.import_price || 0));
    setCapitalPrice(String(item.capital_price || 0));
    setStock(String(item.stock || 0));
    setUnit(
      typeof item.unit === "string"
        ? item.unit
        : item.unit?.name || "cái"
    );
    setTax(String(item.tax || 0));
    setImagePreview(item.imageUrl || "");
    setImageFile(null);
    setShowUnitDropdown(false);
    setShowAddForm(true);
  };

  // DELETE PRODUCT
  const deleteProduct = async (id: string) => {
    const confirmDelete = confirm(
      "Bạn có chắc muốn xóa sản phẩm này?"
    );

    if (!confirmDelete) return;

    try {
      await deleteDoc(doc(db, "products", id));
      toast.success("Đã xóa sản phẩm thành công");
      loadProducts();
    } catch (error) {
      console.log(error);

      toast.error("Xóa sản phẩm thất bại");
    }
  };

  // DOWNLOAD PRODUCT IMPORT TEMPLATE
  const downloadProductTemplate = () => {
    const headers = [
      "main_name", "short_name", "product_location",
      "price", "import_price", "capital_price", "stock", "unit", "tax",
    ];

    const exampleRow = [
      "Tên sản phẩm chính", "Tên sản phẩm phụ", "Kệ A1",
      "10000", "8000", "8000", "100", "Cái", "8",
    ];

    const csvContent = [
      headers.join(","),
      exampleRow.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mau-nhap-san-pham.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // EXPORT CSV
  const exportProductsToCSV = () => {
    if (products.length === 0) {
      toast.error("Chưa có sản phẩm để xuất file");
      return;
    }

    const headers = [
      "name","main_name","short_name",
      "product_code",
      "product_location",
      "price",
      "import_price",
      "capital_price",
      "stock",
      "unit",
      "tax",
    ];

    const rows = products.map((item: any) => [
      item.name || "", item.main_name || "", item.short_name || "",
      item.product_code || "",
      item.product_location || "",
      Number(item.price || 0),
      Number(item.import_price || 0),
      Number(item.capital_price || 0),
      Number(item.stock || 0),
      typeof item.unit === "string"
        ? item.unit || "cái"
        : item.unit?.name || "cái",
      Number(item.tax || 0),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) =>
        row
          .map((cell) => {
            const value = String(cell).replace(/"/g, '""');
            return `"${value}"`;
          })
          .join(",")
      ),
    ].join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = `danh-sach-san-pham-${Date.now()}.csv`;
    link.click();

    URL.revokeObjectURL(url);
  };

  // PARSE CSV LINE
  const parseCSVLine = (line: string) => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === '"' && inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current);
        current = "";
      } else {
        current += char;
      }
    }

    result.push(current);

    return result.map((item) => item.trim());
  };

  // IMPORT CSV
  const importProductsFromCSV = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const confirmImport = confirm(
      "Bạn có chắc muốn nhập file sản phẩm này không?"
    );

    if (!confirmImport) {
      event.target.value = "";
      return;
    }

    try {
      const text = await file.text();

      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        toast.error("File không có dữ liệu sản phẩm");
        event.target.value = "";
        return;
      }

      const headers = parseCSVLine(lines[0]).map((header) =>
        header.trim()
      );

      const hasMainName =
        headers.includes("main_name") || headers.includes("name");

      if (!hasMainName) {
        toast.error(
          "File CSV cần có cột main_name (Tên chính). File mẫu mới gồm: main_name,short_name,product_location,price,import_price,capital_price,stock,unit,tax"
        );
        event.target.value = "";
        return;
      }

      let successCount = 0;
let skipCount = 0;

const existingNames = new Set(
  products.flatMap((item: any) =>
    getProductNameKeys(item)
  )
);

// Đọc lại sản phẩm trực tiếp từ Firestore để lấy mã A lớn nhất hiện tại.
const latestProductsSnapshot = await getDocs(
  collection(db, "products")
);

const latestProducts = latestProductsSnapshot.docs.map(
  (docItem) => ({
    id: docItem.id,
    ...docItem.data(),
  })
);

let nextProductNumber = 1;

latestProducts.forEach((item: any) => {
  const code = String(item.product_code || "").trim();
  const match = code.match(/^A(\d+)$/i);

  if (match) {
    const number = Number(match[1]);

    if (number >= nextProductNumber) {
      nextProductNumber = number + 1;
    }
  }
});

const existingCodes = new Set(
  latestProducts.map((item: any) =>
    String(item.product_code || "")
      .trim()
      .toLowerCase()
  )
);

      for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);

        const row: any = {};

        headers.forEach((header, index) => {
          row[header] = values[index] || "";
        });

        const productName = String(row.main_name || row.name || "").trim();

        if (!productName) {
          skipCount++;
          continue;
        }

        const normalizedName =
          normalizeProductName(
            row.main_name || productName
          );

let productCode = `A${nextProductNumber}`;

while (existingCodes.has(productCode.toLowerCase())) {
  nextProductNumber++;
  productCode = `A${nextProductNumber}`;
}

const normalizedCode =
  productCode.toLowerCase();

if (existingNames.has(normalizedName)) {
  skipCount++;
  continue;
}

if (existingCodes.has(normalizedCode)) {
  skipCount++;
  continue;
}

        await addDoc(collection(db, "products"), {
          name: productName,
          main_name: String(row.main_name||productName).trim(),
          short_name:
  String(
    row.short_name ||
    row.main_name ||
    row.name
  ).trim(),
          product_code: productCode,
          product_location: String(
            row.product_location || ""
          ).trim(),

          price: Number(row.price || 0),
          import_price: Number(row.import_price || 0),
          capital_price: Number(row.capital_price || 0),

          stock: Number(row.stock || 0),
          unit: String(row.unit || "cái").trim(),
          tax: Number(row.tax || 0),

          createdAt: new Date(),
        });

        existingNames.add(normalizedName);
existingCodes.add(normalizedCode);
nextProductNumber++;
successCount++;
      }

      toast.success(
        `Nhập file xong. Thành công: ${successCount}. Bỏ qua: ${skipCount}.`
      );

      event.target.value = "";
      setCurrentPage(1);

      loadProducts();
    } catch (error) {
      console.log(error);

      toast.error("Nhập file thất bại. Vui lòng kiểm tra lại file CSV.");

      event.target.value = "";
    }
  };

  // SEARCH
  const filteredProducts = products.filter((item: any) => {
    const keyword = search.toLowerCase();
    if (vatFilter !== "all" && Number(item.tax ?? 0) !== Number(vatFilter)) return false;
    if (canViewCostPrice && costFilter !== "all") {
      const cost = Number(item.capital_price ?? 0);
      if (!Number.isFinite(cost)) return false;
      if (costFilter === "custom") {
        if (costFrom !== "" && cost < Number(costFrom)) return false;
        if (costTo !== "" && cost > Number(costTo)) return false;
      } else {
        const [lower, upper] = costFilter.split(":");
        if (cost < Number(lower)) return false;
        if (upper !== "" && cost >= Number(upper)) return false;
      }
    }

    const itemName=(item.name||"").toLowerCase();
    const itemMain=(item.main_name||"").toLowerCase();
    const itemShort=(item.short_name||"").toLowerCase();
    const itemCode = item.product_code?.toLowerCase() || "";
    const itemLocation =
      item.product_location?.toLowerCase() || "";

    return (
      itemName.includes(keyword) ||
      itemMain.includes(keyword) ||
      itemShort.includes(keyword) ||
      itemCode.includes(keyword) ||
      itemLocation.includes(keyword)
    );
  });

  // Sắp xếp toàn bộ kết quả trước khi phân trang, không sửa dữ liệu gốc.
  const displayedProducts = stockSort
    ? [...filteredProducts].sort((a: any, b: any) => {
        const difference = Number(a.stock || 0) - Number(b.stock || 0);
        return stockSort === "desc" ? -difference : difference;
      })
    : filteredProducts;

  const totalPages = Math.ceil(
    filteredProducts.length / itemsPerPage
  );

  const startIndex =
    (currentPage - 1) * itemsPerPage;

  const paginatedProducts =
    displayedProducts.slice(
      startIndex,
      startIndex + itemsPerPage
    );

  const pageIds = paginatedProducts.map((p: any) => String(p.id));
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedProductIds.includes(id));
  const selectedProducts = products.filter((p: any) => selectedProductIds.includes(String(p.id)));
  const toggleSelectProduct = (id: string) => {
    setSelectedProductIds((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  };
  const toggleSelectPage = () => {
    setSelectedProductIds((old) => allPageSelected
      ? old.filter((id) => !pageIds.includes(id))
      : Array.from(new Set([...old, ...pageIds])));
  };

  const printSelectedBarcodes = () => {
    // CODE39: hỗ trợ chữ in hoa, số và dấu gạch ngang của mã sản phẩm.
    const patterns: Record<string, string> = {
      '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn',
      '4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw',
      '8':'wnnwnnwnn','9':'nnwwnnwnn','A':'wnnnnwnnw','B':'nnwnnwnnw',
      'C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn',
      'G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn',
      'K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww',
      'O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn',
      'S':'nnwnnnwwn','T':'nnnnwnwwn','U':'wwnnnnnnw','V':'nwwnnnnnw',
      'W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn',
      '-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','$':'nwnwnwnnn',
      '/':'nwnwnnnwn','+':'nwnnnwnwn','%':'nnnwnwnwn','*':'nwnnwnwnn'
    };
    const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] || c));
    const barcode = (raw: string) => {
      const code = raw.trim().toUpperCase();
      if (!code || [...code].some((ch) => !patterns[ch])) return '';
      let x = 0;
      const bars: string[] = [];
      for (const ch of `*${code}*`) {
        const pattern = patterns[ch];
        for (let i = 0; i < pattern.length; i++) {
          const width = pattern[i] === 'w' ? 3 : 1;
          if (i % 2 === 0) bars.push(`<rect x="${x}" y="0" width="${width}" height="42"/>`);
          x += width;
        }
        x += 1;
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} 42" preserveAspectRatio="none">${bars.join('')}</svg>`;
    };
    const invalid = barcodeRows.filter((p) => !barcode(p.code));
    if (invalid.length) { toast.error('Có mã sản phẩm không hỗ trợ in CODE39. Kiểm tra lại mã đã chọn.'); return; }
    const popup = window.open('', '_blank', 'width=850,height=650');
    if (!popup) { toast.error('Trình duyệt đang chặn cửa sổ in mã vạch'); return; }
    // Giấy tem đôi: 2 tem 35 x 22 mm trên một hàng, tổng khổ danh nghĩa 70 x 22 mm.
    // Nếu giấy có khoảng hở giữa hai tem, cần hiệu chỉnh theo kích thước bước tem thực tế.
    const labels = barcodeRows.flatMap((p) => Array.from({ length: p.quantity }, () => {
      const codeText = barcodeShowCode ? `<span>${esc(p.code)}</span>` : '';
      const priceText = barcodeShowPrice ? `<span>${esc(Number(p.price).toLocaleString('vi-VN'))}đ</span>` : '';
      const footer = (barcodeShowCode || barcodeShowPrice)
        ? `<div class="footer ${barcodeShowCode && barcodeShowPrice ? 'both' : 'single'}">${codeText}${priceText}</div>` : '';
      return `<div class="label"><div class="name">${esc(p.name)}</div>${barcode(p.code)}${footer}</div>`;
    }));
    if (labels.length % 2 !== 0) labels.push('<div class="label empty"></div>');
    const sheets = Array.from({ length: labels.length / 2 }, (_, i) => `<div class="sheet">${labels[i * 2]}${labels[i * 2 + 1]}</div>`).join('');
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>In mã vạch - tem đôi 35x22 mm</title><style>
      @page{size:70mm 22mm;margin:0}
      *{box-sizing:border-box}
      html,body{margin:0;padding:0;width:70mm;font-family:Arial,sans-serif;color:#000}
      .sheet{width:70mm;height:22mm;display:grid;grid-template-columns:35mm 35mm;break-after:page;page-break-after:always;overflow:hidden}
      .sheet:last-child{break-after:auto;page-break-after:auto}
      .label{width:35mm;height:22mm;padding:1mm 1.5mm;overflow:hidden;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4mm}
      .name{width:100%;font-size:8px;line-height:1.15;height:7mm;overflow:hidden;overflow-wrap:anywhere;display:flex;align-items:center;justify-content:center}
      .label svg{width:29mm;height:7mm;display:block;flex-shrink:0}
      .footer{width:29mm;font-size:9px;font-weight:400;line-height:1.1;min-height:3mm;display:flex;align-items:center}
      .footer.both{justify-content:space-between;padding:0}
      .footer.single{justify-content:center}
      @media screen{body{background:#eee}.sheet{background:white;outline:1px solid #ddd;margin-bottom:3mm}}
      @media print{html,body{background:white!important;print-color-adjust:exact;-webkit-print-color-adjust:exact}}
    </style></head><body>${sheets}</body></html>`);
    popup.document.close();
    popup.focus();
    popup.setTimeout(() => popup.print(), 350);
  };

  const runBulkAction = async () => {
    if (!bulkAction || selectedProducts.length === 0 || bulkBusy) return;
    if (bulkAction === 'stock') { setShowBulkStock(true); setBulkAction(''); return; }
    if (bulkAction === 'print') { openBarcodeSetup(); setBulkAction(''); return; }
    if (!canEditProduct && bulkAction !== 'delete') { toast.error('Bạn không có quyền chỉnh sửa sản phẩm'); return; }
    if (bulkAction === 'delete' && !canDeleteProduct) { toast.error('Bạn không có quyền xóa sản phẩm'); return; }
    const label = bulkAction === 'delete' ? 'XÓA' : bulkAction === 'inactive' ? 'NGỪNG GIAO DỊCH' : 'CHO GIAO DỊCH';
    if (!window.confirm(`Bạn có chắc muốn ${label} ${selectedProducts.length} sản phẩm đã chọn?`)) return;
    setBulkBusy(true);
    let done = 0;
    try {
      for (const p of selectedProducts) {
        try {
          if (bulkAction === 'delete') await deleteDoc(doc(db, 'products', p.id));
          else await updateDoc(doc(db, 'products', p.id), { isActive: bulkAction === 'active', status: bulkAction === 'active' ? 'active' : 'inactive' });
          done++;
        } catch (error) { console.error('Thao tác hàng loạt thất bại:', p.id, error); }
      }
      if (done === selectedProducts.length) toast.success(`Đã xử lý ${done} sản phẩm`);
      else toast.error(`Thành công ${done}/${selectedProducts.length} sản phẩm. Vui lòng kiểm tra lại.`);
      setSelectedProductIds([]);
      setBulkAction('');
      await loadProducts();
    } finally { setBulkBusy(false); }
  };

  const visiblePageNumbers = (() => {
    const maxButtons = 5;

    if (totalPages <= maxButtons) {
      return Array.from(
        { length: totalPages },
        (_, index) => index + 1
      );
    }

    let start = Math.max(1, currentPage - 2);
    let end = start + maxButtons - 1;

    if (end > totalPages) {
      end = totalPages;
      start = end - maxButtons + 1;
    }

    return Array.from(
      { length: end - start + 1 },
      (_, index) => start + index
    );
  })();

  if (loading) {
    return (
      <div className="p-10 text-2xl">
        Đang tải sản phẩm.
      </div>
    );
  }

  return (
    <main className="min-h-screen min-w-0 bg-slate-100 px-3 py-4">
      <div className="w-full max-w-none">
        {/* HEADER */}
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 mb-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-sky-700">
              Quản lý sản phẩm
            </h1>

            <p className="text-xs text-slate-500 mt-0.5">
              Quản lý danh sách sản phẩm, tồn kho, giá bán và VAT
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2">
            
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={importProductsFromCSV}
            />
<button
  type="button"
  onClick={downloadProductTemplate}
  className="border border-sky-500 text-sky-700 hover:bg-sky-50 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition"
>
  Tải file mẫu
</button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="bg-white border border-sky-500 text-sky-700 hover:bg-sky-50 px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold"
            >
              Nhập file
            </button>

            <button
              type="button"
              onClick={exportProductsToCSV}
              className="bg-green-600 hover:bg-green-700 text-white px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold"
            >
              Xuất file
            </button>

            <button
              type="button"
              onClick={() => {
  if (!showAddForm) {
    setProductCode(generateProductCode());
  }

  setShowAddForm((prev) => !prev);
}}
              className="bg-sky-600 hover:bg-sky-700 text-white px-2 sm:px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold"
            >
              {showAddForm ? "Ẩn form" : "+ Thêm sản phẩm"}
            </button>
          </div>
        </div>
<div
  className={`fixed inset-0 bg-black/40 z-40 ${
    showAddForm
      ? "block"
      : "hidden"
  }`}
  onClick={() => setShowAddForm(false)}
/>
        {/* ADD FORM */}
        
        {showAddForm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
  <div
    className="bg-white w-full max-w-7xl max-h-[90dvh] overflow-y-auto p-4 sm:p-7 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200"
    onClick={(e) =>
      e.stopPropagation()
    }
  >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              <div className="xl:col-span-2">
                <label className="block mb-2 text-sm font-semibold text-black">
                  Tên chính <span className="text-red-500">*</span>
                </label>

                <input
                  type="text"
                  placeholder="Nhập tên chính"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={mainName}
                  onChange={(e) => {
                    setMainName(e.target.value);
                    setName(e.target.value);
                  }}
                />
              </div>

              <div className="xl:col-span-2">
                <label className="block mb-2 text-sm font-semibold text-black">
                  Tên phụ
                </label>

                <input
                  type="text"
                  placeholder="Ví dụ: NE555"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                />
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Mã sản phẩm <span className="text-red-500">*</span>
                </label>

                <input
                  type="text"
                  placeholder="Nhập mã sản phẩm"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={productCode}
                  onChange={(e) =>
                    setProductCode(e.target.value)
                  }
                />
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Vị trí sản phẩm
                </label>

                <input
                  type="text"
                  placeholder="VD: Kệ A1, Ngăn B2"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={productLocation}
                  onChange={(e) =>
                    setProductLocation(e.target.value)
                  }
                />
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Giá bán <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  placeholder="Nhập giá bán"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>

<div>
  <label className="block mb-2 text-sm font-semibold text-black">MIN</label>
  <input type="text" inputMode="numeric" placeholder="Chưa thiết lập"
    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
    value={formatMoneyInput(minPrice)}
    onChange={(e) => setMinPrice(getRawMoneyInput(e.target.value))}
  />
</div>

{canViewCostPrice && (
<>
              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Giá nhập <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  placeholder="Nhập giá nhập"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={importPrice}
                  onChange={(e) =>
                    setImportPrice(e.target.value)
                  }
                />
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Giá vốn <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  placeholder="Nhập giá vốn"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={capitalPrice}
                  onChange={(e)=>setCapitalPrice(e.target.value)}
                />
              </div>
</>
)}

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Tồn kho <span className="text-red-500">*</span>
                </label>

                <input
                  type="number"
                  placeholder="Nhập tồn kho"
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  Đơn vị <span className="text-red-500">*</span>
                </label>

                <div className="relative">
                  <input
                    type="text"
                    placeholder="Chọn hoặc nhập đơn vị..."
                    autoComplete="off"
                    className="w-full border border-slate-300 bg-white p-4 pr-10 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={unit}
                    onFocus={() => setShowUnitDropdown(true)}
                    onChange={(e) => {
                      setUnit(e.target.value);
                      setShowUnitDropdown(true);
                    }}
                    onBlur={() => {
                      window.setTimeout(() => {
                        setShowUnitDropdown(false);
                      }, 150);
                    }}
                  />

                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      setShowUnitDropdown((prev) => !prev)
                    }
                    className="absolute right-[7px] top-1/2 -translate-y-1/2 flex items-center justify-center"
                    aria-label="Mở danh sách đơn vị"
                  >
                    <svg
                      width="10"
                      height="6"
                      viewBox="0 0 10 6"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                    >
                      <path
                        d="M1 1L5 5L9 1"
                        stroke="black"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>

                  {showUnitDropdown && (
                    <div className="absolute left-0 top-full z-[100] mt-2 max-h-56 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
                      {filterUnitOptions(unit).length > 0 ? (
                        filterUnitOptions(unit).map((item) => (
                          <button
                            key={item}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setUnit(item);
                              setShowUnitDropdown(false);
                            }}
                            className="block w-full px-4 py-2 text-left text-black hover:bg-sky-50"
                          >
                            {item}
                          </button>
                        ))
                      ) : (
                        <div className="px-4 py-3 text-sm text-slate-500">
                          Không có đơn vị phù hợp
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block mb-2 text-sm font-semibold text-black">
                  VAT <span className="text-red-500">*</span>
                </label>

                <select
                  className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                  value={tax}
                  onChange={(e) => setTax(e.target.value)}
                >
                  <option value="">
                    Chọn VAT
                  </option>

                  <option value="0">
                    VAT 0%
                  </option>

                  <option value="8">
                    VAT 8%
                  </option>

                  <option value="10">
                    VAT 10%
                  </option>
                </select>
              </div>
            </div>
<div className="xl:col-span-4">
  <label className="block mb-2 text-sm font-semibold text-black">
    Hình ảnh sản phẩm
  </label>

  <input
    type="file"
    accept="image/*"
    onChange={handleImageChange}
    className="w-full border border-slate-300 bg-white p-3 rounded-2xl outline-none focus:border-sky-500"
  />

  {imagePreview && (
    <img
      src={imagePreview}
      alt="Preview"
      className="w-32 h-32 object-cover rounded-xl mt-3 border"
    />
  )}
</div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-7 py-3 rounded-2xl font-semibold"
              >
                Hủy
              </button>

              <button
                type="button"
                onClick={addProduct}
                className="bg-sky-600 hover:bg-sky-700 text-white px-8 py-3 rounded-2xl font-semibold"
              >
                Lưu sản phẩm
              </button>
            </div>
          </div>
          </div>
)}

        {/* SEARCH + FILTERS */}
        <div className="bg-white p-2 sm:p-3 rounded-xl shadow-sm border border-slate-200 mb-3 flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Tìm theo tên, mã sản phẩm hoặc vị trí..."
            autoComplete="off"
            className="w-full sm:w-auto sm:flex-1 sm:min-w-[180px] border border-slate-300 bg-white px-3 py-2 rounded-lg text-sm text-black outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
          />
          {canViewCostPrice && (
            <div ref={costFilterRef} className="relative min-w-0">
              <select aria-label="Lọc giá vốn" value={costFilter}
                onClick={() => { if (costFilter === "custom") setShowCostRange(true); }}
                onChange={(e) => { setCostFilter(e.target.value); setShowCostRange(e.target.value === "custom"); setCurrentPage(1); }}
                className="h-[38px] max-w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900">
                <option value="all">Giá vốn: Tất cả</option>
                {[[0,10000],[10000,20000],[20000,30000],[30000,50000],[50000,100000],[100000,200000],[200000,500000],[500000,1000000]].map(([from, to]) => (
                  <option key={from} value={`${from}:${to}`}>{formatMoney(from)} – {formatMoney(to)}</option>
                ))}
                <option value="1000000:">Từ 1.000.000đ trở lên</option>
                <option value="custom">{costFilter === "custom" && (costFrom || costTo) ? `${costFrom ? formatMoney(costFrom) : "0đ"} – ${costTo ? formatMoney(costTo) : "Không giới hạn"}` : "Khoảng giá tùy chỉnh"}</option>
              </select>
              {costFilter === "custom" && showCostRange && (
                <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1 z-30 flex w-[260px] max-w-[80vw] items-center gap-1 rounded-lg border border-slate-300 bg-white p-1 shadow-lg">
                  <input autoFocus aria-label="Giá vốn từ" title="Giá vốn từ (VNĐ)" placeholder="Từ (đ)" inputMode="numeric" value={formatMoneyInput(costFrom)} onChange={(e) => { setCostFrom(getRawMoneyInput(e.target.value)); setCurrentPage(1); }} className="h-8 min-w-0 flex-1 rounded border border-slate-300 px-2 text-sm text-slate-900" />
                  <span className="text-slate-500">–</span>
                  <input aria-label="Giá vốn đến" title="Giá vốn đến (VNĐ)" placeholder="Đến (đ)" inputMode="numeric" value={formatMoneyInput(costTo)} onChange={(e) => { setCostTo(getRawMoneyInput(e.target.value)); setCurrentPage(1); }} className="h-8 min-w-0 flex-1 rounded border border-slate-300 px-2 text-sm text-slate-900" />
                </div>
              )}
            </div>
          )}
          <select aria-label="Lọc VAT" value={vatFilter} onChange={(e) => { setVatFilter(e.target.value); setCurrentPage(1); }} className="h-[38px] rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900">
            <option value="all">VAT: Tất cả</option>
            {[0,5,8,10].map((n) => <option key={n} value={n}>VAT {n}%</option>)}
          </select>
          <button type="button" onClick={() => { setSearch(""); setCostFilter("all"); setVatFilter("all"); setCostFrom(""); setCostTo(""); setShowCostRange(false); setCurrentPage(1); }} className="h-[38px] whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:bg-slate-100">Xóa lọc</button>
          <span className="whitespace-nowrap text-xs text-slate-500">{filteredProducts.length.toLocaleString("vi-VN")} sản phẩm</span>
        </div>

        {selectedProductIds.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm">
            <span className="font-semibold text-sky-800">Đã chọn {selectedProductIds.length} sản phẩm</span>
            <select value={bulkAction} onChange={(e) => setBulkAction(e.target.value)} className="rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm text-slate-900">
              <option value="">Chọn thao tác</option>
              <option value="stock">Kiểm tra tồn kho</option>
              <option value="print">In mã vạch</option>
              {canEditProduct && <option value="active">Đang giao dịch</option>}
              {canEditProduct && <option value="inactive">Ngừng giao dịch</option>}
              {canDeleteProduct && <option value="delete">Xóa sản phẩm</option>}
            </select>
            <button type="button" disabled={!bulkAction || bulkBusy} onClick={() => void runBulkAction()} className="rounded-lg bg-sky-600 px-3 py-2 font-semibold text-white disabled:opacity-40">{bulkBusy ? 'Đang xử lý...' : 'Thực hiện'}</button>
            <button type="button" onClick={() => { setSelectedProductIds([]); setBulkAction(''); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-700">Bỏ chọn</button>
          </div>
        )}
        {showBarcodeSetup && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3" onClick={() => setShowBarcodeSetup(false)}>
            <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-slate-900">Thiết lập in mã vạch</h2>
                <button type="button" onClick={() => setShowBarcodeSetup(false)} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm">Đóng</button>
              </div>
              <p className="mb-3 text-xs text-slate-500">Máy in 350B · Giấy tem đôi 35 × 22 mm (2 tem/hàng). Sửa tên và số tem từng sản phẩm; không thay đổi dữ liệu gốc. Khi in chọn tỷ lệ 100%, lề 0, tắt đầu/chân trang.</p>
              <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-800">
                <span className="font-medium">Thông tin dưới mã vạch:</span>
                <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={barcodeShowCode} onChange={(e) => setBarcodeShowCode(e.target.checked)} /> Hiện mã sản phẩm</label>
                <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" checked={barcodeShowPrice} onChange={(e) => setBarcodeShowPrice(e.target.checked)} /> Hiện giá bán</label>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[660px] text-sm">
                  <thead className="bg-slate-100 text-slate-800"><tr><th className="p-2 text-left">Mã SP</th><th className="p-2 text-left">Tên in trên tem</th><th className="w-32 p-2 text-center">Giá in trên tem</th><th className="w-28 p-2 text-center">Số tem</th></tr></thead>
                  <tbody>{barcodeRows.map((row, index) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="p-2 font-semibold text-slate-700">{row.code}</td>
                      <td className="p-2"><input aria-label={`Tên tem ${row.code}`} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-slate-900" value={row.name} onChange={(e) => setBarcodeRows((prev) => prev.map((r, i) => i === index ? { ...r, name: e.target.value } : r))} /></td>
                      <td className="p-2"><input aria-label={`Giá tem ${row.code}`} type="number" min={0} step={1} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-right text-slate-900 disabled:bg-slate-100" disabled={!barcodeShowPrice} value={row.price} onChange={(e) => setBarcodeRows((prev) => prev.map((r, i) => i === index ? { ...r, price: Number(e.target.value) } : r))} /></td>
                      <td className="p-2"><input aria-label={`Số tem ${row.code}`} type="number" min={1} max={1000} step={1} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-center text-slate-900" value={row.quantity} onChange={(e) => setBarcodeRows((prev) => prev.map((r, i) => i === index ? { ...r, quantity: Number(e.target.value) } : r))} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                <span className="text-sm font-semibold text-slate-700">Tổng số tem: {barcodeRows.reduce((sum, row) => sum + (Number.isInteger(row.quantity) && row.quantity > 0 ? row.quantity : 0), 0)}</span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setShowBarcodeSetup(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Hủy</button>
                  <button type="button" onClick={() => {
                    if (barcodeShowPrice && barcodeRows.some((r) => !Number.isFinite(r.price) || r.price < 0)) { toast.error('Giá in trên tem phải là số không âm'); return; }
                    if (barcodeRows.some((r) => !r.name.trim() || !Number.isInteger(r.quantity) || r.quantity < 1 || r.quantity > 1000)) { toast.error('Nhập tên tem và số lượng nguyên từ 1 đến 1000 cho mỗi sản phẩm'); return; }
                    if (barcodeRows.reduce((sum, r) => sum + r.quantity, 0) > 5000) { toast.error('Chỉ in tối đa 5.000 tem mỗi lần'); return; }
                    printSelectedBarcodes();
                  }} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">In tem</button>
                </div>
              </div>
            </div>
          </div>
        )}
        {showBulkStock && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3" onClick={() => setShowBulkStock(false)}>
            <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-bold text-slate-900">Kiểm tra tồn kho ({selectedProducts.length} sản phẩm)</h2><button onClick={() => setShowBulkStock(false)} className="rounded-lg bg-slate-100 px-3 py-1">Đóng</button></div>
              <p className="mb-2 text-xs text-slate-500">Đây là bảng xem nhanh tồn kho hiện tại, không tạo phiếu kiểm kho và không thay đổi số lượng.</p>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Mã SP</th><th className="p-2">Tên sản phẩm</th><th className="p-2">Vị trí</th><th className="p-2 text-right">Tồn kho</th></tr></thead><tbody>{selectedProducts.map((p: any) => <tr key={p.id} className="border-b"><td className="p-2">{p.product_code}</td><td className="p-2">{p.short_name || p.main_name || p.name}</td><td className="p-2">{p.product_location || '---'}</td><td className="p-2 text-right font-semibold">{Number(p.stock || 0).toLocaleString('vi-VN')}</td></tr>)}</tbody></table></div>
            </div>
          </div>
        )}

        {/* MOBILE PRODUCT CARDS - giữ nguyên bảng desktop */}
        <div className="md:hidden space-y-3">
          {paginatedProducts.map((item: any) => (
            <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm min-w-0">
              <div className="flex items-start gap-3 min-w-0">
                <input type="checkbox" aria-label={`Chọn ${item.product_code || item.name}`} checked={selectedProductIds.includes(String(item.id))} onChange={() => toggleSelectProduct(String(item.id))} className="mt-1 h-4 w-4 shrink-0 accent-sky-600" />
                {item.imageUrl && (
                  <img src={item.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg border object-cover" />
                )}
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => openEditModal(item)} className="block w-full break-words text-left font-semibold text-slate-900 hover:text-sky-700 hover:underline" title="Nhấn để sửa sản phẩm">{item.short_name || item.main_name || item.name}</button>
                  <div className="mt-0.5 break-words text-xs text-slate-500">{item.main_name || item.name}</div>
                  <div className="mt-1 text-xs text-slate-600">Mã: <span className="font-semibold">{item.product_code || "---"}</span></div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-sm">
                <div className="min-w-0"><div className="text-xs text-slate-500">Giá bán</div><div className="font-bold text-sky-700">{formatMoney(item.price)}</div></div>
                {visibleColumns.stock && <div><div className="text-xs text-slate-500">Tồn kho</div><div className="font-semibold text-slate-900">{Number(item.stock || 0).toLocaleString("vi-VN")}</div></div>}
                <div className="min-w-0"><div className="text-xs text-slate-500">Vị trí</div><div className="break-words text-slate-900">{editingLocationId === item.id ? (
                  <input autoFocus type="text" value={locationDraft} disabled={savingLocation}
                    onChange={(e) => setLocationDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); void saveQuickLocation(item); }
                      if (e.key === "Escape") { e.stopPropagation(); setEditingLocationId(null); }
                    }}
                    onBlur={() => { if (!savingLocation) void saveQuickLocation(item); }}
                    className="w-full min-w-0 rounded border border-sky-400 px-2 py-1 text-sm outline-none" />
                ) : (
                  <button type="button" onClick={() => startEditLocation(item)}
                    className="text-left text-sky-700 hover:underline"
                    title="Nhấn để cập nhật vị trí">
                    {item.product_location || "---"}
                  </button>
                )}</div></div>
                <div><div className="text-xs text-slate-500">Đơn vị</div><div className="text-slate-900">{typeof item.unit === "string" ? item.unit || "cái" : item.unit?.name || "cái"}</div></div>
                {canViewCostPrice && visibleColumns.importPrice && <div><div className="text-xs text-slate-500">Giá nhập</div><div className="text-slate-900">{formatMoney(item.import_price)}</div></div>}
                {canViewCostPrice && visibleColumns.capitalPrice && <div><div className="text-xs text-slate-500">Giá vốn</div><div className="text-slate-900">{formatMoney(item.capital_price)}</div></div>}
                {visibleColumns.vat && <div><div className="text-xs text-slate-500">VAT</div><div className="text-slate-900">{Number(item.tax || 0)}%</div></div>}
              </div>
              {visibleColumns.actions && <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
                {canEditProduct && <button type="button" onClick={() => openEditModal(item)} title="Sửa" aria-label="Sửa sản phẩm" className="inline-flex h-[26px] w-[26px] items-center justify-center rounded bg-yellow-500 text-white hover:bg-yellow-600"><ProductActionIcon kind="edit" /></button>}
                <button type="button" onClick={() => copyProduct(item)} title="Sao chép" aria-label="Sao chép sản phẩm" className="inline-flex h-[26px] w-[26px] items-center justify-center rounded bg-sky-500 text-white hover:bg-sky-600"><ProductActionIcon kind="copy" /></button>
                {canDeleteProduct && <button type="button" onClick={() => deleteProduct(item.id)} title="Xóa" aria-label="Xóa sản phẩm" className="inline-flex h-[26px] w-[26px] items-center justify-center rounded bg-red-500 text-white hover:bg-red-600"><ProductActionIcon kind="delete" /></button>}
              </div>}
            </article>
          ))}
          {filteredProducts.length === 0 && <div className="rounded-2xl bg-white p-6 text-center text-slate-500">Không tìm thấy sản phẩm phù hợp</div>}
        </div>

        {/* TABLE */}
        <div className="hidden md:block bg-white rounded-3xl shadow-sm border border-slate-200 overflow-x-auto">
          <table className="w-full min-w-[1120px] table-fixed">
            <colgroup>
              <col style={{ width: "56%" }} />
              {(() => {
                const count = 4
                  + (canViewCostPrice && visibleColumns.importPrice ? 1 : 0)
                  + (canViewCostPrice && visibleColumns.capitalPrice ? 1 : 0)
                  + (visibleColumns.stock ? 1 : 0)
                  + (visibleColumns.vat ? 1 : 0)
                  + (visibleColumns.actions ? 1 : 0);
                return Array.from({ length: count }, (_, index) => (
                  <col key={index} style={{ width: `${44 / count}%` }} />
                ));
              })()}
            </colgroup>
            <thead className="bg-slate-800 text-white">
              <tr>
                <th className="px-2 py-3 text-left">

  <div className="flex items-center gap-2">
    <input type="checkbox" aria-label="Chọn tất cả sản phẩm trên trang" title="Chọn tất cả sản phẩm trên trang" checked={allPageSelected} onChange={toggleSelectPage} className="h-4 w-4 accent-sky-500" />

    <button
      ref={columnButtonRef}
      type="button"
      onClick={() => {
        if (columnButtonRef.current) {
          const rect =
            columnButtonRef.current.getBoundingClientRect();

          setColumnPopupPosition({
            top: rect.bottom + 8,
            left: rect.left,
          });
        }

        if (!showColumnSettings) {
          setDraftVisibleColumns(visibleColumns);
        }

        setShowColumnSettings((prev) => !prev);
      }}
      className="hover:scale-110 transition text-lg"
      title="Chọn cột hiển thị"
    >
      ⚙️
    </button>

    <span>Tên sản phẩm</span>

  </div>

  {showColumnSettings && (
    <div
      ref={columnPopupRef}
      className="fixed bg-white border border-slate-200 shadow-2xl rounded-2xl p-4 w-[180px] z-[9999]"
      style={{
        top: `${columnPopupPosition.top}px`,
        left: `${columnPopupPosition.left}px`,
      }}
    >

      <h3 className="font-bold mb-3 text-slate-800 text-sm">
        Hiển thị cột
      </h3>

      <div className="space-y-2 text-sm text-slate-700">

        {canViewCostPrice && (
  <label className="flex items-center gap-2 cursor-pointer">
    <input
      type="checkbox"
      checked={draftVisibleColumns.importPrice}
      onChange={() =>
        setDraftVisibleColumns((prev) => ({
          ...prev,
          importPrice: !prev.importPrice,
        }))
      }
    />
    <span>Giá nhập</span>
  </label>
)}

        {canViewCostPrice && (
  <label className="flex items-center gap-2 cursor-pointer">
    <input
      type="checkbox"
      checked={draftVisibleColumns.capitalPrice}
      onChange={() =>
        setDraftVisibleColumns((prev) => ({
          ...prev,
          capitalPrice: !prev.capitalPrice,
        }))
      }
    />
    <span>Giá vốn</span>
  </label>
)}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draftVisibleColumns.stock}
            onChange={() =>
              setDraftVisibleColumns((prev) => ({
                ...prev,
                stock:
                  !prev.stock,
              }))
            }
          />
          <span>Tồn kho</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draftVisibleColumns.vat}
            onChange={() =>
              setDraftVisibleColumns((prev) => ({
                ...prev,
                vat:
                  !prev.vat,
              }))
            }
          />
          <span>VAT</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={draftVisibleColumns.actions}
            onChange={() =>
              setDraftVisibleColumns((prev) => ({
                ...prev,
                actions:
                  !prev.actions,
              }))
            }
          />
          <span>Hành động</span>
        </label>

      </div>

      <button
        type="button"
        onClick={saveVisibleColumns}
        className="mt-4 w-full rounded-xl bg-sky-600 px-3 py-2 text-sm font-bold text-white hover:bg-sky-700"
      >
        Lưu
      </button>

    </div>
  )}

</th>
                <th className="px-1 py-3 text-center">
                  Mã SP
                </th>

                <th className="px-1 py-3 text-center">
                  Vị trí
                </th>

                {canViewCostPrice &&
  visibleColumns.importPrice && (
    <th className="px-1 py-3 text-center">
      Giá nhập
    </th>
)}

                <th className="px-1 py-3 text-center">
                  Giá bán
                </th>

                {canViewCostPrice &&
  visibleColumns.capitalPrice && (
    <th className="px-1 py-3 text-center">
      Giá vốn
    </th>
)}

                {visibleColumns.stock && (
  <th className="px-1 py-3 text-center" aria-sort={stockSort === "desc" ? "descending" : stockSort === "asc" ? "ascending" : "none"}>
    <button type="button" onClick={toggleStockSort} className="inline-flex items-center gap-1 hover:text-sky-200 cursor-pointer" title="Nhấn để sắp xếp tồn kho cao đến thấp hoặc ngược lại">
      Tồn kho {stockSort === "desc" ? "↓" : stockSort === "asc" ? "↑" : ""}
    </button>
  </th>
)}

                <th className="px-1 py-3 text-center">
                  Đơn vị
                </th>

                {visibleColumns.vat && (
  <th className="px-1 py-3 text-center">
    VAT
  </th>
)}

                {visibleColumns.actions && (
<th className="px-1 py-3 text-center">
  Hành động
</th>
)}
              </tr>
            </thead>

            <tbody>
              {paginatedProducts.map((item: any) => (
                <tr
                  key={item.id}
                  className="border-b border-slate-200 hover:bg-slate-50"
                >
                  <td className="px-2 py-2">

  <div className="flex items-center gap-2">
    <input type="checkbox" aria-label={`Chọn ${item.product_code || item.name}`} checked={selectedProductIds.includes(String(item.id))} onChange={() => toggleSelectProduct(String(item.id))} className="h-4 w-4 shrink-0 accent-sky-600" />

    {item.imageUrl && (

      <img
        src={item.imageUrl}
        alt=""
        className="w-10 h-10 object-cover rounded-lg border"
      />

    )}

    <div className="flex flex-col">
      <button type="button" onClick={() => openEditModal(item)} className="text-left font-semibold text-black hover:text-sky-700 hover:underline cursor-pointer" title="Nhấn để sửa sản phẩm">
  {item.short_name ||
    item.main_name ||
    item.name}
</button>
      <span className="text-sm text-slate-500">{item.main_name || item.name}</span>
    </div>

  </div>

</td>

                  <td className="px-1 py-2 text-center text-black">
                    {item.product_code || "---"}
                  </td>

                  <td className="px-1 py-2 text-center text-black">
                    {editingLocationId === item.id ? (
                      <input autoFocus type="text" value={locationDraft} disabled={savingLocation}
                        onChange={(e) => setLocationDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); void saveQuickLocation(item); }
                          if (e.key === "Escape") { e.stopPropagation(); setEditingLocationId(null); }
                        }}
                        onBlur={() => { if (!savingLocation) void saveQuickLocation(item); }}
                        className="w-full min-w-0 rounded-lg border border-sky-400 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-sky-100"
                        placeholder="Nhập vị trí" />
                    ) : (
                      <button type="button" onClick={() => startEditLocation(item)}
                        className="text-center text-sky-700 hover:underline"
                        title="Nhấn để cập nhật vị trí">
                        {item.product_location || "---"}
                      </button>
                    )}
                  </td>

                  {canViewCostPrice &&
  visibleColumns.importPrice && (
    <td className="px-1 py-2 text-center text-black">
      {formatMoney(item.import_price)}
    </td>
)}

                  <td className="px-1 py-2 text-center text-sky-700 font-semibold">
                    {formatMoney(item.price)}
                  </td>

                  {canViewCostPrice &&
  visibleColumns.capitalPrice && (
    <td className="px-1 py-2 text-center text-black">
      {formatMoney(item.capital_price)}
    </td>
)}

                  {visibleColumns.stock && (
  <td className="px-1 py-2 text-center text-black font-semibold">
    {Number(item.stock || 0).toLocaleString("vi-VN")}
  </td>
)}

                  <td className="px-1 py-2 text-center text-black">
                    {typeof item.unit === "string"
                      ? item.unit || "cái"
                      : item.unit?.name || "cái"}
                  </td>

                  {visibleColumns.vat && (
  <td className="px-1 py-2 text-center text-black">
    {Number(item.tax || 0)}%
  </td>
)}

                  {visibleColumns.actions && (
                    <td className="px-1 py-2">
                      <div className="flex items-center justify-center gap-1">
                        {canEditProduct && (
                          <button type="button" onClick={() => openEditModal(item)} title="Sửa" aria-label="Sửa sản phẩm" className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded bg-yellow-500 text-white hover:bg-yellow-600">
                            <ProductActionIcon kind="edit" />
                          </button>
                        )}
                        <button type="button" onClick={() => copyProduct(item)} title="Sao chép" aria-label="Sao chép sản phẩm" className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded bg-sky-500 text-white hover:bg-sky-600">
                          <ProductActionIcon kind="copy" />
                        </button>
                        {canDeleteProduct && (
                          <button type="button" onClick={() => deleteProduct(item.id)} title="Xóa" aria-label="Xóa sản phẩm" className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded bg-red-500 text-white hover:bg-red-600">
                            <ProductActionIcon kind="delete" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}

              {filteredProducts.length === 0 && (
                <tr>
                  <td
                    colSpan={10}
                    className="p-10 text-center text-slate-500"
                  >
                    Không tìm thấy sản phẩm phù hợp
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        {filteredProducts.length > 0 && (
          <div className="bg-white mt-5 p-3 sm:p-4 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 flex flex-wrap items-center justify-center sm:justify-end gap-3">
            <div className="text-sm text-slate-600 whitespace-nowrap">
              Từ{" "}
              <span className="font-semibold text-black">
                {startIndex + 1}
              </span>
              {" "}đến{" "}
              <span className="font-semibold text-black">
                {Math.min(
                  startIndex + itemsPerPage,
                  filteredProducts.length
                )}
              </span>
              {" "}trên tổng{" "}
              <span className="font-semibold text-black">
                {filteredProducts.length}
              </span>
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-600 whitespace-nowrap">
              <span>Hiển thị</span>
              <select
                value={itemsPerPage}
                onChange={(e) => {
                  setItemsPerPage(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="border border-slate-300 bg-white px-3 py-2 rounded-xl text-black outline-none focus:border-sky-500"
              >
                <option value={15}>15</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
              <span>sản phẩm / trang</span>
            </div>

            {totalPages > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((prev) =>
                      Math.max(prev - 1, 1)
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ◀
                </button>

                {visiblePageNumbers.map((page) => (
                  <button
                    key={page}
                    type="button"
                    onClick={() => setCurrentPage(page)}
                    className={`flex h-9 min-w-9 items-center justify-center rounded-xl border px-2 font-semibold ${
                      currentPage === page
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-300 bg-white text-black hover:bg-slate-50"
                    }`}
                  >
                    {page}
                  </button>
                ))}

                {visiblePageNumbers.length > 0 &&
                  visiblePageNumbers[visiblePageNumbers.length - 1] < totalPages && (
                    <span className="px-1 font-semibold text-slate-500">
                      ...
                    </span>
                  )}

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((prev) =>
                      Math.min(prev + 1, totalPages)
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-white font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ▶
                </button>
              </div>
            )}
          </div>
        )}

        {/* EDIT MODAL */}
        {editingProduct && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-2 sm:p-4">
            <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl w-full max-w-5xl max-h-[95dvh] overflow-y-auto p-4 sm:p-7">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">
                    Sửa sản phẩm
                  </h2>

                  <p className="text-slate-500 mt-1">
                    Cập nhật thông tin sản phẩm
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="bg-slate-100 hover:bg-slate-200 w-10 h-10 rounded-full text-xl"
                >
                  ×
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                <div className="xl:col-span-2">
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Tên chính
                  </label>
                  <input
                    type="text"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editMainName}
                    onChange={(e) => {
                      setEditMainName(e.target.value);
                      setEditName(e.target.value);
                    }}
                  />
                </div>

                <div className="xl:col-span-2">
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Tên phụ
                  </label>
                  <input
                    type="text"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editShortName}
                    onChange={(e)=>setEditShortName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Mã sản phẩm
                  </label>

                  <input
                    type="text"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editProductCode}
                    onChange={(e) =>
                      setEditProductCode(e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Vị trí sản phẩm
                  </label>

                  <input
                    type="text"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editProductLocation}
                    onChange={(e) =>
                      setEditProductLocation(e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Giá bán
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={formatMoneyInput(editPrice)}
                    onChange={(e) =>
                      setEditPrice(getRawMoneyInput(e.target.value))
                    }
                  />
                </div>

<div>
  <label className="block mb-2 text-sm font-semibold text-black">Giá MIN (tham khảo)</label>
  <input type="text" inputMode="numeric" placeholder="Chưa thiết lập"
    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
    value={formatMoneyInput(editMinPrice)}
    onChange={(e) => setEditMinPrice(getRawMoneyInput(e.target.value))}
  />
</div>

                {canViewCostPrice && (
  <>
    <div>
      <label className="block mb-2 text-sm font-semibold text-black">
        Giá nhập
      </label>

      <input
        type="text"
        inputMode="numeric"
        className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
        value={formatMoneyInput(editImportPrice)}
        onChange={(e) =>
          setEditImportPrice(getRawMoneyInput(e.target.value))
        }
      />
    </div>

    <div>
      <label className="block mb-2 text-sm font-semibold text-black">
        Giá vốn
      </label>

      <input
        type="text"
        inputMode="numeric"
        className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
        value={formatMoneyInput(editCapitalPrice)}
        onChange={(e) =>
          setEditCapitalPrice(getRawMoneyInput(e.target.value))
        }
      />
    </div>
  </>
)}

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Tồn kho
                  </label>

                  <input
                    type="number"
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editStock}
                    onChange={(e) =>
                      setEditStock(e.target.value)
                    }
                  />
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    Đơn vị
                  </label>

                  <div className="relative">
                    <input
                      type="text"
                      autoComplete="off"
                      className="w-full border border-slate-300 bg-white p-4 pr-10 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                      value={editUnit}
                      onFocus={() =>
                        setShowEditUnitDropdown(true)
                      }
                      onChange={(e) => {
                        setEditUnit(e.target.value);
                        setShowEditUnitDropdown(true);
                      }}
                      onBlur={() => {
                        window.setTimeout(() => {
                          setShowEditUnitDropdown(false);
                        }, 150);
                      }}
                    />

                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        setShowEditUnitDropdown((prev) => !prev)
                      }
                      className="absolute right-[7px] top-1/2 -translate-y-1/2 flex items-center justify-center"
                      aria-label="Mở danh sách đơn vị"
                    >
                      <svg
                        width="10"
                        height="6"
                        viewBox="0 0 10 6"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path
                          d="M1 1L5 5L9 1"
                          stroke="black"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>

                    {showEditUnitDropdown && (
                      <div className="absolute left-0 top-full z-[100] mt-2 max-h-56 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white py-2 shadow-xl">
                        {filterUnitOptions(editUnit).length > 0 ? (
                          filterUnitOptions(editUnit).map((item) => (
                            <button
                              key={item}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setEditUnit(item);
                                setShowEditUnitDropdown(false);
                              }}
                              className="block w-full px-4 py-2 text-left text-black hover:bg-sky-50"
                            >
                              {item}
                            </button>
                          ))
                        ) : (
                          <div className="px-4 py-3 text-sm text-slate-500">
                            Không có đơn vị phù hợp
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block mb-2 text-sm font-semibold text-black">
                    VAT
                  </label>

                  <select
                    className="w-full border border-slate-300 bg-white p-4 rounded-2xl text-black outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                    value={editTax}
                    onChange={(e) =>
                      setEditTax(e.target.value)
                    }
                  >
                    <option value="0">
                      VAT 0%
                    </option>

                    <option value="8">
                      VAT 8%
                    </option>

                    <option value="10">
                      VAT 10%
                    </option>
                  </select>
                </div>
              </div>
<div>
  <label className="block text-sm font-medium mb-2">
    Hình ảnh sản phẩm
  </label>

  <input
    type="file"
    accept="image/*"
    onChange={handleImageChange}
    className="w-full border border-slate-300 bg-white p-3 rounded-2xl outline-none focus:border-sky-500"
  />

  {imagePreview && (
    <img
      src={imagePreview}
      alt="Preview"
      className="w-32 h-32 object-cover rounded-xl mt-3 border"
    />
  )}
</div>
              <div className="flex flex-wrap justify-end gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(null);
                    setShowStockHistory(false);
                    setStockHistory([]);
                  }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-6 py-3 rounded-2xl font-semibold"
                >
                  Hủy
                </button>

                <button
                  type="button"
                  onClick={openStockHistory}
                  className="border border-amber-500 bg-white px-6 py-3 rounded-2xl font-semibold text-amber-700 hover:bg-amber-50"
                >
                  Lịch sử kho
                </button>

                <button
                  type="button"
                  onClick={saveEditProduct}
                  className="bg-sky-600 hover:bg-sky-700 text-white px-7 py-3 rounded-2xl font-semibold"
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          </div>
        )}

        {showStockHistory && editingProduct && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
            <div className="max-h-[88vh] w-full max-w-6xl overflow-hidden rounded-3xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b p-5">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">
                    Lịch sử kho
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    {editingProduct.short_name ||
                      editingProduct.main_name ||
                      editingProduct.name}
                    {editingProduct.product_code
                      ? ` • ${editingProduct.product_code}`
                      : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowStockHistory(false)}
                  className="h-10 w-10 rounded-full bg-slate-100 text-xl hover:bg-slate-200"
                >
                  ×
                </button>
              </div>

              <div className="max-h-[calc(88vh-90px)] overflow-auto">
                {loadingStockHistory ? (
                  <div className="p-10 text-center text-slate-500">
                    Đang tải lịch sử kho...
                  </div>
                ) : stockHistory.length === 0 ? (
                  <div className="p-10 text-center">
                    <div className="text-lg font-semibold text-slate-700">
                      Chưa có lịch sử kho
                    </div>

                    <p className="mt-2 text-sm text-slate-500">
                      Lịch sử sẽ xuất hiện sau khi POS bắt đầu ghi dữ liệu vào
                      collection inventory_movements.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] border-collapse">
                      <thead className="sticky top-0 bg-slate-800 text-white">
                        <tr>
                          <th className="p-3 text-left">Thời gian</th>
                          <th className="p-3 text-left">Loại</th>
                          <th className="p-3 text-left">Chứng từ</th>
                          <th className="p-3 text-left">Khách hàng</th>
                          <th className="p-3 text-right">Tồn trước</th>
                          <th className="p-3 text-right">Thay đổi</th>
                          <th className="p-3 text-right">Tồn sau</th>
                          <th className="p-3 text-left">Người thao tác</th>
                        </tr>
                      </thead>

                      <tbody>
                        {stockHistory.map((movement) => {
                          const quantity = Number(movement.quantity || 0);
                          const isOut = movement.direction === "out";

                          return (
                            <tr
                              key={movement.id}
                              className="border-b border-slate-200 hover:bg-slate-50"
                            >
                              <td className="p-3 whitespace-nowrap">
                                {formatHistoryDate(movement.createdAt)}
                              </td>

                              <td className="p-3">
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    isOut
                                      ? "bg-red-100 text-red-700"
                                      : "bg-green-100 text-green-700"
                                  }`}
                                >
                                  {getMovementLabel(movement)}
                                </span>
                              </td>

                              <td className="p-3 font-semibold text-sky-700">
                                {movement.orderCode || "---"}
                              </td>

                              <td className="p-3">
                                {movement.customerName || "---"}
                              </td>

                              <td className="p-3 text-right">
                                {Number(
                                  movement.stockBefore || 0
                                ).toLocaleString("vi-VN")}
                              </td>

                              <td
                                className={`p-3 text-right font-bold ${
                                  isOut
                                    ? "text-red-600"
                                    : "text-green-600"
                                }`}
                              >
                                {isOut ? "-" : "+"}
                                {quantity.toLocaleString("vi-VN")}
                              </td>

                              <td className="p-3 text-right font-semibold">
                                {Number(
                                  movement.stockAfter || 0
                                ).toLocaleString("vi-VN")}
                              </td>

                              <td className="p-3">
                                {movement.createdByName ||
                                  movement.createdBy ||
                                  "---"}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </main>
  );
}