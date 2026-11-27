import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Toaster } from "@/components/ui/toaster";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Trash2, Save, Send } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { InvoiceBillSheet } from "@/components/invoice/InvoiceBillSheet";
import { InvoiceFormData, InvoiceItem } from "@/types/invoice";
import { calculateInvoiceSummary } from "@/lib/invoice-calculations";
import { generateInvoicePDF } from "@/lib/pdf-generator";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useRoutes } from "@/hooks/useRoutes";
import { useRouteCustomers } from "@/hooks/useRouteCustomers";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const invoiceSchema = z.object({
  clientName: z.string().min(1, "Customer name is required"),
  clientAddress: z.string().min(1, "Customer address is required"),
  clientPhone: z.string().min(1, "Customer phone is required"),
  clientGstNumber: z.string().optional(),
  items: z.array(z.any()).min(1, "At least one item is required"),
  notes: z.string().optional(),
});

const createEmptyInvoiceItem = (): InvoiceItem => ({
  id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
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
});

const CreateInvoice = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { routes } = useRoutes(user?.id);
  const [selectedRouteId, setSelectedRouteId] = useState<string>("");
  const { customers } = useRouteCustomers(user?.id, selectedRouteId);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [items, setItems] = useState<InvoiceItem[]>(() => [createEmptyInvoiceItem()]);
  const [invoiceNumberStr, setInvoiceNumberStr] = useState<string>("KD-2627-000001");

  const form = useForm<InvoiceFormData>({
    resolver: zodResolver(invoiceSchema),
    mode: "onChange",
    defaultValues: {
      clientName: "",
      clientAddress: "",
      clientPhone: "",
      clientGstNumber: "",
      items: [],
      notes: "",
    },
  });

  const { register, setValue, watch, formState: { errors } } = form;
  const watchedValues = watch();

  // Load sequential invoice number
  useEffect(() => {
    const fetchInvoiceNumber = async () => {
      try {
        let num = 1;
        if (user?.id) {
          const { count } = await supabase
            .from('invoices')
            .select('*', { count: 'exact', head: true })
            .eq('user_id', user.id);
          num = (count || 0) + 1;
        } else {
          const existingInvoices = JSON.parse(localStorage.getItem('invoiceHistory') || '[]');
          num = existingInvoices.length + 1;
        }
        const yr = new Date().getFullYear().toString().slice(-2);
        const nextYr = (new Date().getFullYear() + 1).toString().slice(-2);
        setInvoiceNumberStr(`KD-${yr}${nextYr}-${num.toString().padStart(6, '0')}`);
      } catch (e) {
        console.error(e);
      }
    };
    fetchInvoiceNumber();
  }, [user?.id]);

  const handleClearInvoice = () => {
    const emptyItems = [createEmptyInvoiceItem()];
    form.reset({
      clientName: "",
      clientAddress: "",
      clientPhone: "",
      clientGstNumber: "",
      items: emptyItems,
      notes: "",
    });
    setItems(emptyItems);
    setSelectedRouteId("");
    setSelectedCustomerId("");
    setClearDialogOpen(false);
    toast({
      title: "Invoice cleared",
      description: "The current invoice details have been cleared.",
    });
  };

  // Handle customer selection
  useEffect(() => {
    if (selectedCustomerId) {
      const customer = customers.find(c => c.id === selectedCustomerId);
      if (customer) {
        setValue('clientName', customer.customer_name, { shouldValidate: true });
        setValue('clientAddress', customer.customer_address, { shouldValidate: true });
        setValue('clientPhone', customer.customer_phone, { shouldValidate: true });
        setValue('clientGstNumber', customer.customer_gst_number || '', { shouldValidate: true });
      }
    }
  }, [selectedCustomerId, customers, setValue]);

  // Load invoice data for editing if available
  useEffect(() => {
    const editData = sessionStorage.getItem('editInvoiceData');
    if (editData) {
      try {
        const { formData } = JSON.parse(editData);
        setValue('clientName', formData.clientName, { shouldValidate: true });
        setValue('clientAddress', formData.clientAddress, { shouldValidate: true });
        setValue('clientPhone', formData.clientPhone, { shouldValidate: true });
        setValue('clientGstNumber', formData.clientGstNumber || '', { shouldValidate: true });
        setValue('notes', formData.notes || '', { shouldValidate: true });
        setItems(formData.items);
        sessionStorage.removeItem('editInvoiceData');
        toast({
          title: "Invoice loaded for editing",
          description: "Make your changes and generate a new invoice",
        });
      } catch (error) {
        console.error('Error loading invoice data:', error);
      }
    }
  }, [setValue, toast]);

  // Update items in form when items state changes
  useEffect(() => {
    setValue("items", items, { shouldValidate: true });
  }, [items, setValue]);

  // Calculate summary whenever items change
  const summary = calculateInvoiceSummary(
    items,
    "karnataka",
    "karnataka"
  );

  // Check if form is valid for PDF generation
  const canGeneratePDF = (
    items.length > 0 &&
    items.some(item => item.description && item.quantity > 0 && item.rate > 0) &&
    !!watchedValues.clientName && !!watchedValues.clientAddress && !!watchedValues.clientPhone
  );

  const handleGeneratePDF = async () => {
    const requiredFields = ['clientName', 'clientAddress', 'clientPhone'];
    const missingFields = requiredFields.filter(field => !watchedValues[field as keyof typeof watchedValues]);
    const validItems = items.filter(item => item.description && item.quantity > 0 && item.rate > 0);

    if (!canGeneratePDF) {
      let errorMessage = "Please fix the following issues: ";
      if (missingFields.length > 0) {
        errorMessage += `Missing required fields: ${missingFields.join(', ')}. `;
      }
      if (validItems.length === 0) {
        errorMessage += "At least one complete item is required. ";
      }
      
      toast({
        title: "Form incomplete",
        description: errorMessage,
        variant: "destructive",
      });
      return;
    }

    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);

    try {
      await generateInvoicePDF(
        { ...watchedValues, items },
        summary,
        user?.id
      );

      toast({
        title: "Invoice generated successfully!",
        description: "Your invoice has been downloaded",
      });
    } catch (error) {
      toast({
        title: "Error generating invoice",
        description: "Please try again",
        variant: "destructive",
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="container mx-auto px-2 md:px-4 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & Quick Route/Customer Selector Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card border rounded-lg p-4 shadow-sm">
          <div className="space-y-1">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">Create GST Invoice</h1>
            <p className="text-xs text-muted-foreground">
              Official Kalyani Enterprises Tax Invoice billing layout
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleGeneratePDF}
              disabled={isGeneratingPdf}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-4"
            >
              <Download className="w-4 h-4 mr-1.5" />
              {isGeneratingPdf ? "Generating PDF…" : "Generate PDF (A5)"}
            </Button>

            <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isGeneratingPdf}
                >
                  <Trash2 className="w-4 h-4 mr-1.5" />
                  Clear
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear this invoice?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will clear all details entered on this bill. Invoices already saved in history will remain untouched.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel type="button">Keep editing</AlertDialogCancel>
                  <AlertDialogAction
                    type="button"
                    onClick={handleClearInvoice}
                    className="bg-destructive hover:bg-destructive/90"
                  >
                    Clear invoice
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Quick Customer Selection Card */}
        <Card className="bg-muted/30">
          <CardContent className="pt-4 pb-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="route" className="text-xs font-semibold">Quick Select Route</Label>
                <Select
                  value={selectedRouteId}
                  onValueChange={(val) => {
                    setSelectedRouteId(val);
                    setSelectedCustomerId("");
                  }}
                >
                  <SelectTrigger id="route" className="h-8 text-xs bg-background">
                    <SelectValue placeholder="Select route..." />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border z-50">
                    {routes.map((route) => (
                      <SelectItem key={route.id} value={route.id} className="text-xs">
                        {route.route_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label htmlFor="customer" className="text-xs font-semibold">Select Customer</Label>
                <Select
                  value={selectedCustomerId}
                  onValueChange={setSelectedCustomerId}
                  disabled={!selectedRouteId}
                >
                  <SelectTrigger id="customer" className="h-8 text-xs bg-background">
                    <SelectValue placeholder={selectedRouteId ? "Select customer..." : "Choose a route first"} />
                  </SelectTrigger>
                  <SelectContent className="bg-popover border z-50">
                    {customers.map((customer) => (
                      <SelectItem key={customer.id} value={customer.id} className="text-xs">
                        {customer.customer_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cloned Invoice Bill Sheet (Exact Match to PDF Page 1) */}
        <form onSubmit={(e) => e.preventDefault()}>
          <InvoiceBillSheet
            formData={watchedValues}
            items={items}
            onItemsChange={setItems}
            register={register}
            invoiceNumber={invoiceNumberStr}
          />
        </form>
      </div>
      <Toaster />
    </div>
  );
};

export default CreateInvoice;
