import React, { useState } from "react";
import { Plus, Trash2, Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InvoiceItem, ENTERPRISE_DETAILS, InvoiceFormData } from "@/types/invoice";
import { calculateItemAmounts } from "@/lib/invoice-calculations";
import { cn } from "@/lib/utils";
import { CustomItem, useCustomItems } from "@/hooks/useCustomItems";
import { useAuth } from "@/hooks/useAuth";
import logoAsset from "@/assets/kalyani-logo.jpeg.asset.json";
import { UseFormRegister } from "react-hook-form";

interface InvoiceBillSheetProps {
  formData: InvoiceFormData;
  items: InvoiceItem[];
  onItemsChange: (items: InvoiceItem[]) => void;
  register: UseFormRegister<InvoiceFormData>;
  invoiceNumber?: string | number;
}

const GST_RATES = [
  { value: 0, label: "0" },
  { value: 5, label: "5" },
  { value: 12, label: "12" },
  { value: 18, label: "18" },
  { value: 28, label: "28" },
];

export const InvoiceBillSheet: React.FC<InvoiceBillSheetProps> = ({
  formData,
  items,
  onItemsChange,
  register,
  invoiceNumber = "KG-2627-000001",
}) => {
  const { user } = useAuth();
  const { customItems, isLoading, refetch } = useCustomItems(user?.id);
  const [openPopovers, setOpenPopovers] = useState<Record<string, boolean>>({});
  const [searchQueries, setSearchQueries] = useState<Record<string, string>>({});

  const togglePopover = (itemId: string, open: boolean) => {
    setOpenPopovers((prev) => ({ ...prev, [itemId]: open }));
    if (open) {
      setSearchQueries((prev) => ({ ...prev, [itemId]: "" }));
      void refetch();
    }
  };

  const addItem = () => {
    const newItem: InvoiceItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      description: "",
      quantity: 1,
      uom: "case",
      rate: 0,
      gstRate: 5,
      hsnCode: "",
      itemsLeft: "",
      amount: 0,
      gstAmount: 0,
      totalAmount: 0,
    };
    onItemsChange([...items, newItem]);
  };

  const removeItem = (id: string) => {
    onItemsChange(items.filter((item) => item.id !== id));
  };

  const updateItem = (id: string, field: keyof InvoiceItem, value: any) => {
    const updatedItems = items.map((item) => {
      if (item.id === id) {
        const updatedItem = { ...item, [field]: value };
        return calculateItemAmounts(updatedItem);
      }
      return item;
    });
    onItemsChange(updatedItems);
  };

  const handleItemSelect = (itemId: string, selectedCustomItem: CustomItem) => {
    const updatedItems = items.map((item) => {
      if (item.id === itemId) {
        const updatedItem = {
          ...item,
          description: selectedCustomItem.item_name,
          hsnCode: selectedCustomItem.default_hsn ?? item.hsnCode,
          rate: Number(selectedCustomItem.default_rate ?? item.rate),
          gstRate: Number(selectedCustomItem.default_gst ?? item.gstRate),
          uom: selectedCustomItem.default_uom ?? item.uom,
        };
        return calculateItemAmounts(updatedItem);
      }
      return item;
    });
    onItemsChange(updatedItems);
    togglePopover(itemId, false);
  };

  // Totals calculations
  const totalQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const totalTaxable = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalGst = items.reduce((sum, item) => sum + Number(item.gstAmount || 0), 0);
  const grandTotal = items.reduce((sum, item) => sum + Number(item.totalAmount || 0), 0);

  const currentDate = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <div className="w-full bg-white text-black border-2 border-black shadow-2xl rounded-sm overflow-hidden select-text text-xs">
      {/* 1. Header Section */}
      <div className="relative p-4 pb-2 border-b-2 border-black flex flex-col items-center justify-center text-center">
        {/* Logo in top-right */}
        <div className="absolute right-3 top-3 w-16 h-14 md:w-20 md:h-16 flex items-center justify-center">
          {logoAsset?.url ? (
            <img
              src={logoAsset.url}
              alt="Kalyani Enterprises Logo"
              className="max-h-full max-w-full object-contain"
              onError={(e) => {
                // hide on error
                (e.target as HTMLElement).style.display = "none";
              }}
            />
          ) : (
            <div className="font-bold text-xs text-primary border border-gray-400 p-1 rounded">KALYANI</div>
          )}
        </div>

        <h3 className="text-xs md:text-sm font-extrabold tracking-widest uppercase text-gray-900">
          TAX INVOICE
        </h3>
        <h1 className="text-xl md:text-2xl font-black tracking-tight text-black mt-0.5 uppercase">
          {ENTERPRISE_DETAILS.businessName}
        </h1>
        <p className="text-[11px] md:text-xs font-semibold text-gray-800 mt-0.5">
          {ENTERPRISE_DETAILS.businessAddress}, Mob. : {ENTERPRISE_DETAILS.businessPhone}
        </p>
      </div>

      {/* 2. GST & FSSAI Banner */}
      <div className="border-b-2 border-black px-3 py-1 bg-gray-50 flex flex-wrap justify-between items-center font-bold text-[11px] md:text-xs">
        <div>
          <span>GST No. : </span>
          <span className="font-black text-black">{ENTERPRISE_DETAILS.gstNumber}</span>
        </div>
        <div className="font-black text-black uppercase tracking-wide border border-black rounded px-2 py-0.5 bg-white">
          GOPAL CHIPS
        </div>
        <div>
          <span>FSSAI No. : </span>
          <span className="font-black text-black">{ENTERPRISE_DETAILS.foodLicenseNumber}</span>
        </div>
      </div>

      {/* 3. Bill To / Party & Invoice Info Section */}
      <div className="grid grid-cols-1 md:grid-cols-12 border-b-2 border-black">
        {/* Left Column: Bill To / Ship To Party Details */}
        <div className="md:col-span-7 p-3 border-b md:border-b-0 md:border-r-2 border-black space-y-2">
          <div className="font-bold uppercase text-[11px] text-gray-900 border-b border-gray-300 pb-0.5">
            Bill To/Ship To Party Details
          </div>
          <div className="space-y-1.5 pt-1">
            <Input
              {...register("clientName", { required: true })}
              placeholder="ENTER CUSTOMER / SHOP NAME *"
              className="h-8 font-black text-sm uppercase placeholder:normal-case placeholder:font-normal border-gray-300 focus:border-black"
            />
            <Input
              {...register("clientAddress", { required: true })}
              placeholder="Address / Location *"
              className="h-7 text-xs border-gray-300 focus:border-black"
            />
            <div className="grid grid-cols-2 gap-2">
              <Input
                {...register("clientPhone", { required: true })}
                placeholder="Mobile / Phone *"
                className="h-7 text-xs border-gray-300 focus:border-black"
              />
              <Input
                {...register("clientGstNumber")}
                placeholder="Customer GST No (Optional)"
                className="h-7 text-xs border-gray-300 focus:border-black"
              />
            </div>
            <div className="flex items-center text-[11px] font-bold text-gray-800 pt-0.5">
              <span>Place of Supply :&nbsp;</span>
              <span className="uppercase text-black">KARNATAKA</span>
            </div>
          </div>
        </div>

        {/* Right Column: Invoice Details */}
        <div className="md:col-span-5 p-3 flex flex-col justify-between space-y-2">
          <div className="space-y-2">
            <div className="flex justify-between items-center border-b border-gray-300 pb-1">
              <span className="text-[11px] font-semibold text-gray-700">Invoice No. :</span>
              <span className="font-black text-sm tracking-wide text-black">{invoiceNumber}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-300 pb-1">
              <span className="text-[11px] font-semibold text-gray-700">Invoice Date :</span>
              <span className="font-bold text-xs text-black">{currentDate}</span>
            </div>
            <div className="flex justify-between items-center border-b border-gray-300 pb-1">
              <span className="text-[11px] font-semibold text-gray-700">Vehicle No :</span>
              <span className="font-mono font-bold text-xs">{ENTERPRISE_DETAILS.vehicleNumber}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-semibold text-gray-700">State :</span>
              <span className="font-bold text-xs">Karnataka</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Items Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border-b-2 border-black text-left">
          <thead>
            <tr className="border-b-2 border-black bg-gray-100 font-bold text-black text-[11px]">
              <th className="p-2 border-r border-black w-10 text-center">Sr. No.</th>
              <th className="p-2 border-r border-black min-w-[200px]">Product Name (with HSN)</th>
              <th className="p-2 border-r border-black w-14 text-center">Qty</th>
              <th className="p-2 border-r border-black w-16 text-center">UOM</th>
              <th className="p-2 border-r border-black w-20 text-right">Amount</th>
              <th className="p-2 border-r border-black w-16 text-center">GST %</th>
              <th className="p-2 border-r border-black w-14 text-center">CGST</th>
              <th className="p-2 border-r border-black w-14 text-center">SGST</th>
              <th className="p-2 border-r border-black w-20 text-right">GST Amt</th>
              <th className="p-2 border-r border-black w-24 text-right">Total</th>
              <th className="p-2 w-10 text-center"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={item.id} className="border-b border-black hover:bg-gray-50/50">
                {/* Sr. No. */}
                <td className="p-1.5 border-r border-black text-center font-bold text-gray-700">
                  {index + 1}
                </td>

                {/* Product Name with HSN */}
                <td className="p-1.5 border-r border-black">
                  <div className="space-y-1">
                    <Popover
                      open={openPopovers[item.id]}
                      onOpenChange={(open) => togglePopover(item.id, open)}
                    >
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          role="combobox"
                          aria-expanded={openPopovers[item.id]}
                          className="w-full justify-between text-xs h-7 px-2 font-medium bg-transparent border-gray-300"
                        >
                          <span className="truncate">
                            {item.description || "Select / Search Product..."}
                          </span>
                          <ChevronsUpDown className="ml-1 h-3 w-3 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[300px] p-0 bg-background z-50 shadow-lg border" align="start">
                        <div className="flex items-center border-b px-2 py-1">
                          <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 opacity-50" />
                          <input
                            className="flex h-7 w-full rounded-md bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                            placeholder="Search items..."
                            value={searchQueries[item.id] || ""}
                            onChange={(e) =>
                              setSearchQueries((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                          />
                        </div>
                        <div className="max-h-[220px] overflow-y-auto p-1">
                          {(() => {
                            const q = (searchQueries[item.id] || "").toLowerCase().trim();
                            const filtered = q
                              ? customItems.filter((ci) => ci.item_name.toLowerCase().includes(q))
                              : customItems;
                            if (filtered.length === 0) {
                              return (
                                <div className="text-center py-3 text-xs text-muted-foreground">
                                  {isLoading ? "Loading..." : "No item found."}
                                </div>
                              );
                            }
                            return filtered.map((customItem) => (
                              <button
                                type="button"
                                key={customItem.id}
                                onClick={() => handleItemSelect(item.id, customItem)}
                                className="relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-1 text-xs outline-none hover:bg-accent hover:text-accent-foreground"
                              >
                                <Check
                                  className={cn(
                                    "mr-1.5 h-3.5 w-3.5",
                                    item.description === customItem.item_name ? "opacity-100" : "opacity-0"
                                  )}
                                />
                                {customItem.item_name}
                              </button>
                            ));
                          })()}
                        </div>
                      </PopoverContent>
                    </Popover>

                    {/* Combined HSN display / edit */}
                    <div className="flex items-center space-x-1">
                      <span className="text-[10px] text-gray-500 font-semibold">HSN:</span>
                      <Input
                        type="text"
                        value={item.hsnCode || ""}
                        onChange={(e) => updateItem(item.id, "hsnCode", e.target.value)}
                        placeholder="HSN (e.g. 22029990)"
                        className="h-5 text-[11px] px-1 py-0 border-gray-300 w-32 font-mono"
                      />
                    </div>
                  </div>
                </td>

                {/* Qty */}
                <td className="p-1.5 border-r border-black">
                  <Input
                    type="number"
                    min="0"
                    value={item.quantity}
                    onChange={(e) => updateItem(item.id, "quantity", parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs text-center border-gray-300 px-1 font-bold"
                  />
                </td>

                {/* UOM */}
                <td className="p-1.5 border-r border-black">
                  <Input
                    type="text"
                    value={item.uom}
                    onChange={(e) => updateItem(item.id, "uom", e.target.value)}
                    placeholder="case"
                    className="h-7 text-xs text-center border-gray-300 px-1 uppercase"
                  />
                </td>

                {/* Amount (Unit Rate) */}
                <td className="p-1.5 border-r border-black">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={item.rate}
                    onChange={(e) => updateItem(item.id, "rate", parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs text-right border-gray-300 px-1 font-semibold"
                  />
                </td>

                {/* GST % (for editing; omitted when printing PDF) */}
                <td className="p-1.5 border-r border-black">
                  <Select
                    value={item.gstRate.toString()}
                    onValueChange={(val) => updateItem(item.id, "gstRate", parseInt(val))}
                  >
                    <SelectTrigger className="h-7 text-xs px-1 border-gray-300">
                      <SelectValue placeholder="%" />
                    </SelectTrigger>
                    <SelectContent>
                      {GST_RATES.map((rate) => (
                        <SelectItem key={rate.value} value={rate.value.toString()} className="text-xs">
                          {rate.label}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>

                {/* CGST % (auto half of GST %) */}
                <td className="p-1.5 border-r border-black text-center font-semibold text-gray-900">
                  {(() => {
                    const half = Number(item.gstRate || 0) / 2;
                    return `${Number.isInteger(half) ? half : half.toFixed(1)}%`;
                  })()}
                </td>

                {/* SGST % (auto half of GST %) */}
                <td className="p-1.5 border-r border-black text-center font-semibold text-gray-900">
                  {(() => {
                    const half = Number(item.gstRate || 0) / 2;
                    return `${Number.isInteger(half) ? half : half.toFixed(1)}%`;
                  })()}
                </td>

                {/* GST Amt */}
                <td className="p-1.5 border-r border-black text-right font-semibold text-gray-900 pr-2">
                  ₹{item.gstAmount.toFixed(2)}
                </td>

                {/* Total */}
                <td className="p-1.5 border-r border-black text-right font-bold text-black pr-2">
                  ₹{item.totalAmount.toFixed(2)}
                </td>

                {/* Action */}
                <td className="p-1.5 text-center">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(item.id)}
                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </td>
              </tr>
            ))}

            {/* Total Row */}
            <tr className="border-t-2 border-black bg-gray-100 font-black text-black text-xs">
              <td colSpan={2} className="p-2 border-r border-black text-right pr-3 uppercase">
                TOTAL:
              </td>
              <td className="p-2 border-r border-black text-center font-black">
                {totalQty}
              </td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 border-r border-black"></td>
              <td className="p-2 border-r border-black text-right pr-2">
                ₹{totalGst.toFixed(2)}
              </td>
              <td className="p-2 border-r border-black text-right font-black text-sm pr-2">
                ₹{grandTotal.toFixed(2)}
              </td>
              <td className="p-2"></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Add Item row */}
      <div className="p-2 bg-gray-50 border-b-2 border-black flex justify-start">
        <Button
          type="button"
          onClick={addItem}
          variant="outline"
          size="sm"
          className="border-dashed border-gray-400 text-xs h-7 px-3"
        >
          <Plus className="w-3.5 h-3.5 mr-1" />
          Add Item
        </Button>
      </div>

      {/* 5. Footer: Bank Details & Authorised Signatory */}
      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-end bg-white">
        {/* Left: Bank Details */}
        <div className="space-y-1 text-xs">
          <div className="font-bold text-gray-900 uppercase">Bank Details :</div>
          <div className="text-[11px] space-y-0.5">
            <div>
              <span className="font-semibold text-gray-700">Bank Name : </span>
              <span className="font-bold">{ENTERPRISE_DETAILS.bankName}</span>
            </div>
            <div>
              <span className="font-semibold text-gray-700">Account No : </span>
              <span className="font-mono font-bold">{ENTERPRISE_DETAILS.accountNumber}</span>
            </div>
            <div>
              <span className="font-semibold text-gray-700">IFSC Code : </span>
              <span className="font-mono font-bold">{ENTERPRISE_DETAILS.ifscCode}</span>
            </div>
          </div>
        </div>

        {/* Right: Authorised Signatory */}
        <div className="text-right space-y-10">
          <div className="font-black text-sm uppercase tracking-wide">
            {ENTERPRISE_DETAILS.businessName}
          </div>
          <div className="border-t border-gray-400 pt-1 inline-block min-w-[160px] text-center font-bold text-xs text-gray-800">
            Authorised Signatory
          </div>
        </div>
      </div>
    </div>
  );
};
