import { collection, doc, getDoc, setDoc, getDocs, updateDoc, deleteDoc, query, orderBy, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { Lead } from '../types';

const LEADS_COLLECTION = 'leads';

// Generate a safe document ID from the linkedin url or company name
function generateLeadId(linkedinUrl: string, companyName: string): string {
  const seed = (linkedinUrl || companyName || Math.random().toString()).toLowerCase();
  // Simple alphanumeric slug
  return seed.replace(/[^a-z0-9]/g, '').substring(0, 50) || Date.now().toString();
}

export async function addLead(lead: Partial<Lead>): Promise<string> {
  const leadId = generateLeadId(lead.linkedin_url!, lead.company_name!);
  const leadRef = doc(db, LEADS_COLLECTION, leadId);

  try {
    const existing = await getDoc(leadRef);
    if (existing.exists()) {
      throw new Error(`Lead already exists for ${lead.company_name}`);
    }

    const newLead = {
      ...lead,
      id: leadId,
      created_at: serverTimestamp(),
      status: lead.status || 'pending'
    };

    await setDoc(leadRef, newLead);
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, LEADS_COLLECTION);
    return '';
  }
}

export async function getLeads(): Promise<Lead[]> {
  try {
    const q = query(collection(db, LEADS_COLLECTION), orderBy('created_at', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Lead));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, LEADS_COLLECTION);
    return [];
  }
}

export async function updateLeadStatus(id: string, status: 'approved' | 'rejected'): Promise<void> {
  try {
    const leadRef = doc(db, LEADS_COLLECTION, id);
    await updateDoc(leadRef, { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${LEADS_COLLECTION}/${id}`);
  }
}

export async function deleteLead(id: string): Promise<void> {
  try {
    const leadRef = doc(db, LEADS_COLLECTION, id);
    await deleteDoc(leadRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${LEADS_COLLECTION}/${id}`);
  }
}
