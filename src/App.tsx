/**
 * SUPABASE_URL = "https://nobulgaphzdbqrwbigwz.supabase.co"
 * SUPABASE_ANON_KEY = "sb_publishable_vqhXOBaiiFzS4W_MwU3rKw_yT1ZUDY6"
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from './supabaseClient';
import { 
  Plus, 
  Trash2, 
  Search, 
  Download, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  X, 
  ChevronDown, 
  User, 
  Calendar, 
  FileText,
  Moon,
  Sun,
  Loader2,
  Pencil
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utility for Tailwind classes ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface Technician {
  id: string;
  name: string;
  email: string;
  phone: string;
  role?: string;
  is_active: boolean;
}

interface Customer {
  id: string;
  company_name: string;
  contact_person: string;
  designation: string;
  address: string;
  phone?: string;
  email?: string;
}

interface WorkItem {
  id?: string;
  description: string;
  sequence: number;
}

interface JobCard {
  id: string;
  job_number: string;
  customer_id: string;
  technician_ids: string[];
  nature_of_complaint: string;
  complaint_received_at: string;
  attended_at: string;
  completed_at: string;
  customer_authorised_name: string;
  customer_designation: string;
  customer_confirmation_date: string;
  remarks: string;
  signed_pdf_url?: string;
  status: 'PENDING' | 'IN PROGRESS' | 'COMPLETED' | 'CANCELLED';
  created_at: string;
  customers?: Customer;
  technicians?: Technician[]; // Virtual join for display
}

interface ToastState {
  message: string;
  type: 'success' | 'error';
  visible: boolean;
  jobNumber?: string;
}

export default function App() {
  // --- State ---
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [selectedTechIds, setSelectedTechIds] = useState<string[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchResults, setSearchResults] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearch, setCustomerSearch] = useState('');
  const [workItems, setWorkItems] = useState<WorkItem[]>([{ description: '', sequence: 1 }]);
  const [jobCards, setJobCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [lastSavedJobId, setLastSavedJobId] = useState<string | null>(null);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [showTechList, setShowTechList] = useState(true);
  const [activeJobForUpload, setActiveJobForUpload] = useState<{id: string, number: string} | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [toast, setToast] = useState<ToastState>({ message: '', type: 'success', visible: false });

  // Table Search & Filter
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatusFilter, setTableStatusFilter] = useState<string>('ALL');

  // Customer Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [newCustomerData, setNewCustomerData] = useState({
    company_name: '',
    contact_person: '',
    designation: '',
    address: '',
    phone: '',
    email: ''
  });
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);

  // Form Fields
  const [natureOfComplaint, setNatureOfComplaint] = useState('');
  const [attendedDate, setAttendedDate] = useState('');
  const [attendedTime, setAttendedTime] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [completedTime, setCompletedTime] = useState('');
  const [authName, setAuthName] = useState('');
  const [designation, setDesignation] = useState('');
  const [confDate, setConfDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [status, setStatus] = useState<JobCard['status']>('PENDING');

  // --- Refs ---
  const searchRef = useRef<HTMLDivElement>(null);

  // --- Toast Helper ---
  const showToast = (message: string, type: 'success' | 'error', jobNumber?: string) => {
    setToast({ message, type, visible: true, jobNumber });
    setTimeout(() => setToast(prev => ({ ...prev, visible: false })), 4000);
  };

  // --- Initialization ---
  useEffect(() => {
    async function testConnection() {
      try {
        const { data, error } = await supabase.from('technicians').select('count', { count: 'exact', head: true });
        if (error) {
          console.error('Supabase Connection Error:', error);
          showToast(`Supabase Connection Error: ${error.message}`, 'error');
        } else {
          console.log('Supabase Connected Successfully');
        }
      } catch (err) {
        console.error('Unexpected Connection Error:', err);
      }
    }
    testConnection();
    fetchTechnicians();
    fetchJobCards();
    
    // Check system preference for dark mode
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setIsDarkMode(true);
    }
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Handle clicking outside search results
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchResults([]);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- Data Fetching ---
  async function fetchTechnicians() {
    const { data, error } = await supabase
      .from('technicians')
      .select('*')
      .eq('is_active', true)
      .order('name');
    if (data) {
      setTechnicians(data);
      if (data.length === 0) {
        console.warn('No active technicians found in the "technicians" table.');
      }
    }
    if (error) {
      console.error('Error fetching technicians:', error);
      showToast(`Error fetching technicians: ${error.message}`, 'error');
    }
  }

  async function fetchJobCards() {
    const { data, error } = await supabase
      .from('job_cards')
      .select(`
        *,
        customers (company_name, address)
      `)
      .order('created_at', { ascending: false })
      .limit(10);
    
    if (data) {
      setJobCards(data);
    }
    if (error) console.error('Error fetching job cards:', error);
  }

  const uploadSignedPdf = async (jobId: string, jobNumber: string, file: File) => {
    setLoading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${jobNumber}_signed_${Math.random().toString(36).substring(2)}.${fileExt}`;
      const filePath = `signed_pdfs/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('job-cards')
        .upload(filePath, file);

      if (uploadError) {
        if (uploadError.message.includes('bucket not found')) {
          throw new Error("Supabase Storage bucket 'job-cards' not found. Please create it in your Supabase dashboard.");
        }
        throw uploadError;
      }

      const { data: { publicUrl } } = supabase.storage
        .from('job-cards')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('job_cards')
        .update({ signed_pdf_url: publicUrl })
        .eq('id', jobId);

      if (updateError) throw updateError;

      showToast('Signed PDF uploaded successfully!', 'success', jobNumber);
      fetchJobCards();
    } catch (error: any) {
      console.error('Upload error:', error);
      showToast(`❌ Upload failed: ${error.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadClick = (jobId: string, jobNumber: string) => {
    setActiveJobForUpload({ id: jobId, number: jobNumber });
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && activeJobForUpload) {
      uploadSignedPdf(activeJobForUpload.id, activeJobForUpload.number, file);
      setActiveJobForUpload(null);
      e.target.value = ''; 
    }
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingCustomer(true);
    try {
      const { data, error } = await supabase
        .from('customers')
        .insert([newCustomerData])
        .select()
        .single();

      if (error) throw error;

      setSelectedCustomer(data);
      setCustomerSearch(data.company_name);
      setAuthName(data.contact_person || '');
      setDesignation(data.designation || '');
      setIsCustomerModalOpen(false);
      setNewCustomerData({ company_name: '', contact_person: '', designation: '', address: '', phone: '', email: '' });
      showToast('Customer created successfully!', 'success');
    } catch (error: any) {
      console.error('Error creating customer:', error);
      showToast(`Error: ${error.message}`, 'error');
    } finally {
      setIsCreatingCustomer(false);
    }
  };

  const handleCustomerBlur = async () => {
    // Small delay to allow dropdown selection to complete if it was clicked
    setTimeout(async () => {
      if (customerSearch.trim().length >= 2 && !selectedCustomer) {
        setLoading(true);
        try {
          // Check if exact match exists in database (case insensitive)
          const { data, error } = await supabase
            .from('customers')
            .select('*')
            .ilike('company_name', customerSearch.trim())
            .maybeSingle();
          
          if (error) throw error;

          if (!data) {
            // No exact match found, trigger popup compulsory
            setNewCustomerData(prev => ({ ...prev, company_name: customerSearch.trim() }));
            setIsCustomerModalOpen(true);
            showToast('New customer detected. Please complete the registration.', 'success');
          } else {
            // Exact match found, select it automatically
            setSelectedCustomer(data);
            setCustomerSearch(data.company_name);
            setAuthName(data.contact_person || '');
            setDesignation(data.designation || '');
            setSearchResults([]);
          }
        } catch (err) {
          console.error('Error validating customer:', err);
        } finally {
          setLoading(false);
        }
      }
    }, 250);
  };

  const searchCustomers = useCallback(async (query: string) => {
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .ilike('company_name', `%${query}%`)
      .limit(5);
    
    if (data) setSearchResults(data);
    if (error) console.error('Error searching customers:', error);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (customerSearch && !selectedCustomer) {
        searchCustomers(customerSearch);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [customerSearch, selectedCustomer, searchCustomers]);

  // --- Form Actions ---
  const addWorkItem = () => {
    setWorkItems([...workItems, { description: '', sequence: workItems.length + 1 }]);
  };

  const removeWorkItem = (index: number) => {
    if (workItems.length === 1) return;
    const newItems = workItems.filter((_, i) => i !== index).map((item, i) => ({
      ...item,
      sequence: i + 1
    }));
    setWorkItems(newItems);
  };

  const updateWorkItem = (index: number, description: string) => {
    const newItems = [...workItems];
    newItems[index].description = description;
    setWorkItems(newItems);
  };

  const toggleTechnician = (id: string) => {
    setSelectedTechIds(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const editJob = async (job: any) => {
    setEditingJobId(job.id);
    setSelectedTechIds(job.technician_ids || []);
    setSelectedCustomer(job.customers || null);
    setCustomerSearch(job.customers?.company_name || '');
    setNatureOfComplaint(job.nature_of_complaint || '');
    
    if (job.attended_at) {
      const d = new Date(job.attended_at);
      setAttendedDate(d.toISOString().split('T')[0]);
      setAttendedTime(d.toISOString().split('T')[1].slice(0, 5));
    }
    
    if (job.completed_at) {
      const d = new Date(job.completed_at);
      setCompletedDate(d.toISOString().split('T')[0]);
      setCompletedTime(d.toISOString().split('T')[1].slice(0, 5));
    }
    
    setAuthName(job.customer_authorised_name || '');
    setDesignation(job.customer_designation || '');
    setConfDate(job.customer_confirmation_date || '');
    setRemarks(job.remarks || '');
    setStatus(job.status || 'PENDING');

    // Fetch work items for this job
    const { data: items } = await supabase
      .from('job_card_work_items')
      .select('*')
      .eq('job_card_id', job.id)
      .order('sequence');
    
    if (items && items.length > 0) {
      setWorkItems(items.map(i => ({ description: i.description, sequence: i.sequence })));
    } else {
      setWorkItems([{ description: '', sequence: 1 }]);
    }

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTechIds.length === 0) {
      showToast('Please assign at least one engineer.', 'error');
      return;
    }

    setLoading(true);
    try {
      if (!selectedCustomer) {
        showToast('Please select an existing customer or create a new one.', 'error');
        setLoading(false);
        return;
      }
      
      let customerId = selectedCustomer.id;

      // 2. Generate or Use Job Number
      let jobNumber = '';
      if (editingJobId) {
        const existing = jobCards.find(j => j.id === editingJobId);
        jobNumber = existing?.job_number || '';
      } else {
        const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const { count } = await supabase
          .from('job_cards')
          .select('*', { count: 'exact', head: true })
          .gte('created_at', new Date().toISOString().slice(0, 10));
        
        jobNumber = `JC-${dateStr}-${String((count || 0) + 1).padStart(3, '0')}`;
      }

      // 3. Prepare Timestamps
      const attendedAt = `${attendedDate}T${attendedTime}:00Z`;
      const completedAt = `${completedDate}T${completedTime}:00Z`;

      // 4. Insert or Update Job Card
      const jobCardData: any = {
        customer_id: customerId,
        technician_ids: selectedTechIds,
        nature_of_complaint: natureOfComplaint,
        attended_at: attendedAt,
        completed_at: completedAt,
        customer_authorised_name: authName,
        customer_designation: designation,
        customer_confirmation_date: confDate,
        remarks: remarks,
        status: status,
      };

      if (!editingJobId) {
        jobCardData.job_number = jobNumber;
        jobCardData.complaint_received_at = new Date().toISOString();
        jobCardData.technician_signature_url = null;
        jobCardData.customer_signature_url = null;
      }

      let jobCard;
      if (editingJobId) {
        const { data, error: jcError } = await supabase
          .from('job_cards')
          .update(jobCardData)
          .eq('id', editingJobId)
          .select()
          .single();
        if (jcError) throw jcError;
        jobCard = data;

        // Delete old work items
        await supabase.from('job_card_work_items').delete().eq('job_card_id', editingJobId);
      } else {
        const { data, error: jcError } = await supabase
          .from('job_cards')
          .insert([jobCardData])
          .select()
          .single();
        if (jcError) throw jcError;
        jobCard = data;
      }

      // 5. Insert Work Items
      const workItemsToInsert = workItems.map(item => ({
        job_card_id: jobCard.id,
        description: item.description,
        sequence: item.sequence
      }));

      const { error: wiError } = await supabase
        .from('job_card_work_items')
        .insert(workItemsToInsert);

      if (wiError) {
        console.error('Work Items Insert Error:', wiError);
        throw wiError;
      }

      // Success!
      showToast(editingJobId ? `Job Card updated successfully!` : `Job Card saved successfully!`, 'success', jobNumber);
      setLastSavedJobId(jobCard.id);
      resetForm();
      fetchJobCards();

    } catch (error: any) {
      console.error('Submission error:', error);
      let errorMessage = error.message || 'Unknown error';
      
      if (errorMessage.includes("technician_ids")) {
        errorMessage = "Database Schema Mismatch: The 'technician_ids' column is missing in your 'job_cards' table. Please run the SQL fix provided in the instructions.";
      }
      
      showToast(`❌ Failed to save: ${errorMessage}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedTechIds([]);
    setSelectedCustomer(null);
    setCustomerSearch('');
    setNatureOfComplaint('');
    setAttendedDate('');
    setAttendedTime('');
    setCompletedDate('');
    setCompletedTime('');
    setAuthName('');
    setDesignation('');
    setConfDate('');
    setRemarks('');
    setStatus('PENDING');
    setWorkItems([{ description: '', sequence: 1 }]);
    setEditingJobId(null);
  };

  // --- PDF Logic ---
  const getBase64ImageFromURL = async (url: string): Promise<string> => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch image: ${response.statusText}`);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  };

  const generatePDF = async (jobId: string) => {
    const { data: jc, error } = await supabase
      .from('job_cards')
      .select(`
        *,
        customers (*),
        job_card_work_items (*)
      `)
      .eq('id', jobId)
      .single();

    if (error || !jc) {
      alert('Error fetching job card for PDF');
      return;
    }

    const doc = new jsPDF();
    const margin = 20;
    const pageWidth = 210;
    let y = 20;

    // Header Section
    // Logo
    try {
      const logoBase64 = await getBase64ImageFromURL('/logo.png');
      doc.addImage(logoBase64, 'PNG', margin, y - 10, 45, 18);
    } catch (e) {
      console.error('Error adding logo to PDF:', e);
      // Fallback to stylized text if logo fails
      doc.setDrawColor(0, 160, 220);
      doc.setLineWidth(1);
      doc.circle(25, y, 5);
      doc.setFontSize(14);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(40, 40, 40);
      doc.text('SWIFTTECH', 32, y);
      doc.setFontSize(8);
      doc.text('inc', 62, y);
    }

    // Job Metadata (Top Right)
    doc.setFontSize(9);
    doc.setTextColor(40, 40, 40);
    doc.setFont('helvetica', 'normal');
    doc.text(jc.job_number, pageWidth - margin, y - 2, { align: 'right' });
    doc.setTextColor(150);
    doc.text('Customer Copy', pageWidth - margin, y + 2, { align: 'right' });

    // Company Info (Center)
    y = 35;
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(0);
    doc.text('JOB CARD – FIELD SERVICES', pageWidth / 2, y, { align: 'center' });
    y += 6;
    doc.setFontSize(10);
    doc.text('No.27, Somathalagala Mawatha, Gangodawila, Nugegoda', pageWidth / 2, y, { align: 'center' });
    y += 5;
    doc.text('Tel: 0112866836', pageWidth / 2, y, { align: 'center' });
    y += 15;

    // Engineer & Customer Section
    const assignedEngineers = technicians
      .filter(t => jc.technician_ids?.includes(t.id))
      .map(t => t.name);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Engineer assigned', margin, y);
    doc.text(':', margin + 40, y);
    
    if (assignedEngineers.length > 0) {
      assignedEngineers.forEach((name, idx) => {
        doc.text(name, margin + 45, y + (idx * 6));
      });
      y += (assignedEngineers.length * 6);
    } else {
      doc.text('N/A', margin + 45, y);
      y += 6;
    }
    y += 2;

    doc.text('Customer Name', margin, y);
    doc.text(':', margin + 40, y);
    doc.text(jc.customers?.company_name || '', margin + 45, y);
    y += 8;

    doc.text('Customer Address', margin, y);
    doc.text(':', margin + 40, y);
    doc.text(jc.customers?.address || '', margin + 45, y);
    y += 15;

    // Section Header Helper (Grey Bar)
    const greySectionHeader = (title: string, yPos: number) => {
      doc.setFillColor(230, 230, 230);
      doc.rect(margin, yPos - 5, pageWidth - margin * 2, 7, 'F');
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(0);
      doc.text(title.toUpperCase(), margin + 2, yPos);
      return yPos + 8;
    };

    // Nature of the Complain
    y = greySectionHeader('Nature of the Complain', y);
    
    // Date & Time for complaint (on the same line as header text but right aligned)
    const complaintDate = new Date(jc.complaint_received_at || jc.created_at);
    const formattedDate = complaintDate.toLocaleDateString('en-GB');
    const formattedTime = complaintDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase();

    doc.setFont('helvetica', 'bold');
    doc.text('Date', 115, y - 8);
    doc.setFont('helvetica', 'normal');
    doc.text(formattedDate, 126, y - 8);
    
    doc.setFont('helvetica', 'bold');
    doc.text('Time', 155, y - 8);
    doc.setFont('helvetica', 'normal');
    doc.text(formattedTime, 166, y - 8);

    const complaintLines = doc.splitTextToSize(jc.nature_of_complaint || '', pageWidth - margin * 2 - 4);
    complaintLines.forEach((line: string, idx: number) => {
      doc.text(`${idx + 1}. ${line}`, margin + 2, y);
      y += 6;
    });
    y += 5;

    // Work Done
    y = greySectionHeader('Work Done', y);
    jc.job_card_work_items.sort((a: any, b: any) => a.sequence - b.sequence).forEach((item: any, idx: number) => {
      doc.setFont('helvetica', 'normal');
      doc.text(`${idx + 1}. ${item.description} - Completed`, margin + 2, y);
      y += 7;
    });
    y += 15;

    // Signatures
    doc.setFontSize(10);
    doc.text('Signature of Representative………………………………………………………..', margin, y);
    y += 15;

    // Customer Confirmation
    y = greySectionHeader('Customer Confirmation', y);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Confirm that the above services are delivered to me & work carried out is satisfactory.', margin, y);
    y += 10;

    doc.text('Name of the Authorised Person', margin, y);
    doc.text(':', margin + 60, y);
    doc.text(jc.customer_authorised_name || '', margin + 65, y);
    y += 8;

    doc.text('Designation', margin, y);
    doc.text(':', margin + 60, y);
    doc.text(jc.customer_designation || '', margin + 65, y);
    y += 10;

    // Signature Box
    doc.setDrawColor(200);
    doc.rect(margin, y, 60, 25);
    doc.setFontSize(24);
    doc.setFont('courier', 'italic');
    
    // Set transparency to 85% (15% opacity)
    const gState = new (doc as any).GState({ opacity: 0.15 });
    doc.setGState(gState);
    doc.text('Signature', margin + 10, y + 15);
    
    // Reset transparency for subsequent elements
    doc.setGState(new (doc as any).GState({ opacity: 1 }));
    
    y += 35;

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Signature', margin, y);
    doc.setFont('helvetica', 'bold');
    doc.text('Date', 140, y);
    doc.setFont('helvetica', 'normal');
    doc.text(jc.customer_confirmation_date || '', 152, y);
    y += 8;
    doc.text('Customer Remarks', margin, y);

    doc.save(`JobCard_${jc.job_number}.pdf`);
  };

  // --- Render Helpers ---
  const getStatusColor = (status: string) => {
    const s = status.toUpperCase();
    switch (s) {
      case 'COMPLETED': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
      case 'IN PROGRESS': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
      case 'PENDING': return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400';
      case 'CANCELLED': return 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400';
      default: return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400';
    }
  };

  // --- Filtered Job Cards ---
  const filteredJobCards = jobCards.filter(jc => {
    const matchesSearch = 
      jc.job_number.toLowerCase().includes(tableSearch.toLowerCase()) ||
      (jc.customers?.company_name || '').toLowerCase().includes(tableSearch.toLowerCase());
    
    const matchesStatus = tableStatusFilter === 'ALL' || jc.status === tableStatusFilter;
    
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="min-h-screen transition-colors duration-300 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        
        {/* Header & Dark Mode Toggle */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-4 duration-700">
          <div className="text-center md:text-left space-y-1">
            <h1 className="text-4xl font-black tracking-tight text-slate-900 dark:text-white">
              Swifttech <span className="text-blue-600">JOB CARD</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 font-medium tracking-wide uppercase text-xs">
              Field Services Management System
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={async () => {
                const { data, error } = await supabase.from('technicians').select('count', { count: 'exact', head: true });
                if (error) {
                  showToast(`Connection Failed: ${error.message}`, 'error');
                } else {
                  showToast('Supabase Connected Successfully!', 'success');
                }
              }}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-xs font-bold rounded-xl hover:bg-slate-200 transition-all"
            >
              Test Connection
            </button>
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all"
            >
              {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-blue-600" />}
            </button>
            <div className="hidden md:block text-right text-[10px] text-slate-400 dark:text-slate-500 font-mono">
              <p>No.27, Somathalagala Mawatha, Gangodawila, Nugegoda</p>
              <p>Tel: 0112866836</p>
            </div>
          </div>
        </div>

        {/* Toast Notification */}
        {toast.visible && (
          <div className="fixed bottom-8 right-8 z-[100] animate-in slide-in-from-bottom-8 duration-500">
            <div className={cn(
              "shadow-2xl rounded-3xl p-6 flex items-center gap-4 border min-w-[320px]",
              toast.type === 'success' 
                ? "bg-white dark:bg-slate-900 border-emerald-500/30" 
                : "bg-rose-50 dark:bg-rose-950/30 border-rose-500/30"
            )}>
              <div className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center",
                toast.type === 'success' 
                  ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600" 
                  : "bg-rose-100 dark:bg-rose-900/30 text-rose-600"
              )}>
                {toast.type === 'success' ? <CheckCircle2 className="w-6 h-6" /> : <AlertCircle className="w-6 h-6" />}
              </div>
              <div className="flex-1">
                <h4 className={cn(
                  "font-bold",
                  toast.type === 'success' ? "text-slate-900 dark:text-white" : "text-rose-900 dark:text-rose-100"
                )}>
                  {toast.type === 'success' ? 'Success!' : 'Error'}
                </h4>
                <p className={cn(
                  "text-sm mb-2",
                  toast.type === 'success' ? "text-slate-500" : "text-rose-600 dark:text-rose-300"
                )}>
                  {toast.message} {toast.jobNumber && <span className="font-bold underline">{toast.jobNumber} saved!</span>}
                </p>
                {toast.type === 'success' && lastSavedJobId && (
                  <button 
                    onClick={() => generatePDF(lastSavedJobId)}
                    className="flex items-center gap-2 text-xs font-bold text-blue-600 hover:text-blue-700 transition-colors"
                  >
                    <Download className="w-3 h-3" /> Download PDF Now
                  </button>
                )}
              </div>
              <button 
                onClick={() => setToast(prev => ({ ...prev, visible: false }))} 
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Form */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] shadow-2xl shadow-slate-200/50 dark:shadow-none overflow-hidden animate-in fade-in zoom-in-95 duration-700 delay-100">
          <div className={cn(
            "p-8 md:p-12 pb-0 flex flex-col md:flex-row items-center justify-between gap-4",
            editingJobId ? "bg-amber-50/50 dark:bg-amber-900/10" : ""
          )}>
            <div className="flex items-center gap-4">
              <div className={cn(
                "p-4 rounded-2xl",
                editingJobId ? "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" : "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
              )}>
                {editingJobId ? <Pencil className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-3">
                  {editingJobId ? 'Edit Job Card' : 'New Job Card'}
                  {editingJobId && (
                    <span className="px-3 py-1 bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400 text-xs font-mono rounded-lg">
                      {jobCards.find(j => j.id === editingJobId)?.job_number}
                    </span>
                  )}
                </h2>
                <p className="text-sm text-slate-500 font-medium">
                  {editingJobId ? 'Update existing job details and status' : 'Create a new service record'}
                </p>
              </div>
            </div>
            {editingJobId && (
              <button 
                type="button"
                onClick={resetForm}
                className="px-6 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold rounded-xl hover:bg-slate-200 transition-all flex items-center gap-2"
              >
                <X className="w-4 h-4" /> Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={handleFormSubmit} className="p-8 md:p-12 space-y-12">
            
            {/* Section 1: Assignment */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                    <User className="w-4 h-4 text-blue-600" /> Engineers Assigned
                  </label>
                  <button 
                    type="button"
                    onClick={() => setShowTechList(!showTechList)}
                    className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-400"
                  >
                    <ChevronDown className={cn("w-5 h-5 transition-transform duration-300", showTechList ? "rotate-180" : "")} />
                  </button>
                </div>
                
                {/* Selected Engineers Container */}
                <div className="min-h-[60px] p-4 rounded-3xl bg-slate-50 dark:bg-slate-950 border-2 border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 items-center transition-all">
                  {selectedTechIds.length === 0 ? (
                    <span className="text-sm text-slate-400 italic ml-2">No engineers selected</span>
                  ) : (
                    selectedTechIds.map(id => {
                      const tech = technicians.find(t => t.id === id);
                      return tech ? (
                        <span key={id} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 text-xs font-bold border border-blue-100 dark:border-blue-800 shadow-sm animate-in zoom-in-95">
                          {tech.name}
                          <button type="button" onClick={() => toggleTechnician(id)} className="hover:text-rose-500 transition-colors">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ) : null;
                    })
                  )}
                </div>

                {/* Checkbox List */}
                <div className={cn("overflow-hidden transition-all duration-300", showTechList ? "max-h-64 opacity-100" : "max-h-0 opacity-0")}>
                  <div className="max-h-48 overflow-y-auto p-4 rounded-3xl border-2 border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 custom-scrollbar shadow-inner">
                    {technicians.map(t => (
                      <label key={t.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors group">
                        <div className="relative flex items-center">
                          <input 
                            type="checkbox"
                            checked={selectedTechIds.includes(t.id)}
                            onChange={() => toggleTechnician(t.id)}
                            className="w-5 h-5 rounded-md border-2 border-slate-200 dark:border-slate-700 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 transition-all cursor-pointer appearance-none checked:bg-blue-600 checked:border-blue-600"
                          />
                          {selectedTechIds.includes(t.id) && (
                            <CheckCircle2 className="absolute inset-0 w-5 h-5 text-white p-0.5 pointer-events-none" />
                          )}
                        </div>
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-blue-600 transition-colors">
                          {t.name} <span className="text-slate-400 font-normal">- {t.role || 'Engineer'}</span>
                        </span>
                      </label>
                    ))}
                    {technicians.length === 0 && (
                      <p className="text-center text-slate-400 text-sm py-4">Loading technicians...</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4" ref={searchRef}>
                <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <Search className="w-4 h-4 text-blue-600" /> Customer Name
                </label>
                <div className="relative">
                  <input 
                    type="text"
                    value={customerSearch}
                    onChange={(e) => {
                      setCustomerSearch(e.target.value);
                      setSelectedCustomer(null);
                    }}
                    onBlur={handleCustomerBlur}
                    placeholder="Search or type new customer..."
                    className="w-full px-6 py-4 rounded-3xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 focus:ring-0 outline-none transition-all"
                    required
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute z-20 w-full mt-3 bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-top-2">
                      {searchResults.map(c => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setSelectedCustomer(c);
                            setCustomerSearch(c.company_name);
                            setAuthName(c.contact_person || '');
                            setDesignation(c.designation || '');
                            setSearchResults([]);
                          }}
                          className="w-full p-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex flex-col border-b border-slate-50 dark:border-slate-800 last:border-0"
                        >
                          <span className="font-bold text-slate-900 dark:text-white">{c.company_name}</span>
                          <span className="text-xs text-slate-500">{c.address}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()} // Prevent blur before click
                        onClick={() => {
                          setNewCustomerData(prev => ({ ...prev, company_name: customerSearch }));
                          setIsCustomerModalOpen(true);
                          setSearchResults([]);
                        }}
                        className="w-full p-4 text-left hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors flex items-center gap-3 text-blue-600 dark:text-blue-400 font-bold border-t border-slate-100 dark:border-slate-800"
                      >
                        <Plus className="w-5 h-5" />
                        <span>Create New Customer: "{customerSearch}"</span>
                      </button>
                    </div>
                  )}
                  {customerSearch.length >= 2 && searchResults.length === 0 && !selectedCustomer && (
                    <div className="absolute z-20 w-full mt-3 bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-100 dark:border-slate-800 overflow-hidden animate-in fade-in slide-in-from-top-2">
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()} // Prevent blur before click
                        onClick={() => {
                          setNewCustomerData(prev => ({ ...prev, company_name: customerSearch }));
                          setIsCustomerModalOpen(true);
                        }}
                        className="w-full p-4 text-left hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors flex items-center gap-3 text-blue-600 dark:text-blue-400 font-bold"
                      >
                        <Plus className="w-5 h-5" />
                        <span>Create New Customer: "{customerSearch}"</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 2: Complaint */}
            <div className="space-y-4">
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                <FileText className="w-4 h-4 text-blue-600" /> Nature of the Complaint
              </label>
              <textarea 
                value={natureOfComplaint}
                onChange={(e) => setNatureOfComplaint(e.target.value)}
                placeholder="Describe the issue in detail..."
                rows={3}
                className="w-full px-6 py-5 rounded-[2rem] border-2 border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 focus:ring-0 outline-none transition-all resize-none"
                required
              />
            </div>

            {/* Section 3: Work Done */}
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  <CheckCircle2 className="w-4 h-4 text-blue-600" /> Work Done Summary
                </label>
                <button 
                  type="button" 
                  onClick={addWorkItem}
                  className="px-4 py-2 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-black uppercase tracking-widest hover:bg-blue-100 transition-all flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Add Item
                </button>
              </div>
              <div className="space-y-3">
                {workItems.map((item, index) => (
                  <div key={index} className="flex gap-4 items-center group animate-in slide-in-from-left-4 duration-300">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-black text-slate-400">
                      {item.sequence}
                    </div>
                    <input 
                      type="text"
                      value={item.description}
                      onChange={(e) => updateWorkItem(index, e.target.value)}
                      placeholder="Describe work performed..."
                      className="flex-1 px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 focus:ring-0 outline-none transition-all"
                      required
                    />
                    <button 
                      type="button" 
                      onClick={() => removeWorkItem(index)}
                      className="p-3 text-slate-300 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 4: Timeline */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-8 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-4">
                <label className="flex items-center gap-2 text-sm font-bold text-slate-400 uppercase tracking-widest">
                  <Clock className="w-4 h-4" /> Time Attended
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <input 
                    type="date" 
                    value={attendedDate}
                    onChange={(e) => setAttendedDate(e.target.value)}
                    className="px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                  <input 
                    type="time" 
                    value={attendedTime}
                    onChange={(e) => setAttendedTime(e.target.value)}
                    className="px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                </div>
              </div>
              <div className="space-y-4">
                <label className="flex items-center gap-2 text-sm font-bold text-slate-400 uppercase tracking-widest">
                  <CheckCircle2 className="w-4 h-4" /> Time Completed
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <input 
                    type="date" 
                    value={completedDate}
                    onChange={(e) => setCompletedDate(e.target.value)}
                    className="px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                  <input 
                    type="time" 
                    value={completedTime}
                    onChange={(e) => setCompletedTime(e.target.value)}
                    className="px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Section 5: Confirmation */}
            <div className="space-y-8 pt-8 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-[0.2em]">Customer Confirmation</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1">Authorised Name</label>
                  <input 
                    type="text" 
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="w-full px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1">Designation</label>
                  <input 
                    type="text" 
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1">Confirmation Date</label>
                  <input 
                    type="date" 
                    value={confDate}
                    onChange={(e) => setConfDate(e.target.value)}
                    className="w-full px-5 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 ml-1">Remarks</label>
                <textarea 
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  rows={2}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all resize-none"
                />
              </div>
            </div>

            {/* Footer: Status & Submit */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-8 pt-10 border-t border-slate-100 dark:border-slate-800">
              <div className="w-full md:w-72 space-y-2">
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 ml-1">Job Status</label>
                <div className="relative">
                  <select 
                    value={status}
                    onChange={(e) => setStatus(e.target.value as any)}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none appearance-none transition-all font-bold"
                    required
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="IN PROGRESS">IN PROGRESS</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                  <ChevronDown className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={loading}
                className={cn(
                  "w-full md:w-auto px-16 py-5 text-white font-black rounded-full shadow-2xl transition-all transform active:scale-95 flex items-center justify-center gap-3 uppercase tracking-wider",
                  editingJobId 
                    ? "bg-amber-600 hover:bg-amber-700 shadow-amber-500/30" 
                    : "bg-blue-600 hover:bg-blue-700 shadow-blue-500/30",
                  loading && "bg-slate-400 shadow-none"
                )}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>{editingJobId ? 'Updating...' : 'Saving...'}</span>
                  </>
                ) : (
                  editingJobId ? 'UPDATE JOB CARD' : 'SAVE JOB CARD'
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Download PDF Button (Appears after success) */}
        {lastSavedJobId && (
          <div className="flex justify-center animate-in fade-in slide-in-from-top-4 duration-500">
            <button 
              onClick={() => generatePDF(lastSavedJobId)}
              className="w-full md:w-auto px-12 py-5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-full shadow-2xl shadow-emerald-500/30 transition-all transform active:scale-95 flex items-center justify-center gap-3 uppercase tracking-wider"
            >
              <Download className="w-6 h-6" /> DOWNLOAD PDF
            </button>
          </div>
        )}

        {/* Recent Entries Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] shadow-2xl shadow-slate-200/50 dark:shadow-none overflow-hidden animate-in fade-in slide-in-from-bottom-8 duration-700 delay-300">
          {/* Hidden File Input for Table Uploads */}
          <input 
            type="file" 
            accept=".pdf" 
            ref={fileInputRef} 
            onChange={onFileChange} 
            className="hidden" 
          />
          <div className="p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">Recent Entries</h2>
              <div className="flex items-center gap-2 text-slate-400 font-mono text-[10px] uppercase tracking-widest">
                <Clock className="w-3 h-3" /> Live Sync
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              {/* Table Search */}
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text"
                  placeholder="Search Job # or Customer..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all text-sm"
                />
              </div>

              {/* Status Filter */}
              <div className="relative w-full sm:w-44">
                <select 
                  value={tableStatusFilter}
                  onChange={(e) => setTableStatusFilter(e.target.value)}
                  className="w-full pl-4 pr-10 py-3 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none appearance-none transition-all text-sm font-bold"
                >
                  <option value="ALL">ALL STATUS</option>
                  <option value="PENDING">PENDING</option>
                  <option value="IN PROGRESS">IN PROGRESS</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 dark:bg-slate-950/50">
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Job Number</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Customer</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Engineers</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Status</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredJobCards.map((jc) => {
                  const assignedNames = technicians
                    .filter(t => jc.technician_ids?.includes(t.id))
                    .map(t => t.name)
                    .join(', ');

                  return (
                    <tr key={jc.id} className="border-t border-slate-50 dark:border-slate-800 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors group">
                      <td className="px-8 py-6 font-mono text-sm font-bold text-slate-900 dark:text-white">{jc.job_number}</td>
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className="font-bold text-slate-700 dark:text-slate-300">{jc.customers?.company_name}</span>
                          <span className="text-[10px] text-slate-400 truncate max-w-[150px]">{jc.customers?.address}</span>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 italic">
                          {assignedNames || 'None'}
                        </span>
                      </td>
                      <td className="px-8 py-6">
                        <span className={cn("px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider", getStatusColor(jc.status))}>
                          {jc.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          {(jc.status === 'PENDING' || jc.status === 'IN PROGRESS') && (
                            <button 
                              onClick={() => editJob(jc)}
                              className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 transition-all"
                              title="Edit Job Card"
                            >
                              <Pencil className="w-5 h-5" />
                            </button>
                          )}
                          
                          {/* New Upload Button */}
                          <button 
                            onClick={() => handleUploadClick(jc.id, jc.job_number)}
                            className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-all"
                            title="Upload Signed PDF"
                          >
                            <Plus className="w-5 h-5" />
                          </button>

                          <button 
                            onClick={() => generatePDF(jc.id)}
                            className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-all"
                            title="Download PDF"
                          >
                            <Download className="w-5 h-5" />
                          </button>
                          {jc.signed_pdf_url && (
                            <a 
                              href={jc.signed_pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-200 transition-all"
                              title="View Scanned PDF"
                            >
                              <FileText className="w-5 h-5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredJobCards.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-8 py-20 text-center text-slate-400 italic">
                      {tableSearch || tableStatusFilter !== 'ALL' 
                        ? 'No matching job cards found.' 
                        : 'No job cards found. Start by creating one above.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

      {/* Customer Creation Modal */}
      {isCustomerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
            <div className="p-8 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-2xl font-black text-slate-900 dark:text-white">New Customer</h2>
              <button 
                onClick={() => {
                  setIsCustomerModalOpen(false);
                  if (!selectedCustomer) {
                    setCustomerSearch('');
                  }
                }}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-400"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <form onSubmit={handleCreateCustomer} className="p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Company Name</label>
                  <input 
                    type="text"
                    required
                    value={newCustomerData.company_name}
                    onChange={(e) => setNewCustomerData({ ...newCustomerData, company_name: e.target.value })}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Contact Person</label>
                  <input 
                    type="text"
                    required
                    value={newCustomerData.contact_person}
                    onChange={(e) => setNewCustomerData({ ...newCustomerData, contact_person: e.target.value })}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Designation</label>
                <input 
                  type="text"
                  required
                  value={newCustomerData.designation}
                  onChange={(e) => setNewCustomerData({ ...newCustomerData, designation: e.target.value })}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Address</label>
                <textarea 
                  required
                  rows={3}
                  value={newCustomerData.address}
                  onChange={(e) => setNewCustomerData({ ...newCustomerData, address: e.target.value })}
                  className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Phone</label>
                  <input 
                    type="tel"
                    value={newCustomerData.phone}
                    onChange={(e) => setNewCustomerData({ ...newCustomerData, phone: e.target.value })}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 ml-1 uppercase tracking-wider">Email</label>
                  <input 
                    type="email"
                    value={newCustomerData.email}
                    onChange={(e) => setNewCustomerData({ ...newCustomerData, email: e.target.value })}
                    className="w-full px-6 py-4 rounded-2xl border-2 border-slate-50 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 focus:border-blue-500 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="pt-4">
                <button 
                  type="submit"
                  disabled={isCreatingCustomer}
                  className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-full shadow-xl shadow-blue-500/30 transition-all transform active:scale-95 flex items-center justify-center gap-3 uppercase tracking-wider"
                >
                  {isCreatingCustomer ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    'Create Customer'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
