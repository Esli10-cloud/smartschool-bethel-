import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import Modal from "../components/Modal";
import { 
  Plus, 
  Printer, 
  Search, 
  BarChart3, 
  DollarSign, 
  FileSpreadsheet, 
  AlertCircle, 
  ShieldCheck, 
  ClipboardList, 
  ChevronLeft, 
  ChevronRight,
  Filter,
  Calendar,
  XCircle,
  Ban,
  Download
} from "lucide-react";
import { jsPDF } from "jspdf";
import "jspdf-autotable";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
// Configuration des frais d'examen
const EXAM_FEES_CONFIG = {
  BEPC: { label: "BEPC", price: 4500, id: "BEPC" },
  BAC: { label: "BAC", price: 17000, id: "BAC" },
  CAP_INDUS: { label: "CAP", price: 10000, id: "CAP_INDUS" },
  BEP_INDUS: { label: "BEP", price: 10000, id: "BEP_INDUS" },
  CAP_COM: { label: "CAP", price: 6500, id: "CAP_COM" },
  BEP_COM: { label: "BEP", price: 6500, id: "BEP_COM" },
};

const getExamOptionsByClass = (studentClass = "") => {
  if (!studentClass) return [];
  const cls = studentClass.toUpperCase().trim();
  
  // 1. Cas de la 3ème (BEPC uniquement)
  if (cls.includes("3EME") || cls.includes("3ÈME")) {
    return [EXAM_FEES_CONFIG.BEPC];
  }

  // 2. Cas de CAP 3
  if (cls.includes("CAP 3")) {
    return [EXAM_FEES_CONFIG.CAP_INDUS];
  }

  // 3. Cas de BEP 1
  if (cls.includes("BEP 1")) {
    // Si c'est ACC, Compta ou AB3
    if (cls.includes("ACC") || cls.includes("COMPTA") || cls.includes("AB3")) {
      return [EXAM_FEES_CONFIG.CAP_COM]; // 6500
    }
    return [EXAM_FEES_CONFIG.CAP_INDUS]; // 10000
  }

  // 4. Cas de BEP 2
  if (cls.includes("BEP 2")) {
    // Si c'est ACC, Compta ou AB3
    if (cls.includes("ACC") || cls.includes("COMPTA") || cls.includes("AB3")) {
      return [EXAM_FEES_CONFIG.BEP_COM]; // 6500
    }
    return [EXAM_FEES_CONFIG.BEP_INDUS]; // 10000
  }

  // 5. Cas des Terminales
  if (cls.includes("TLE") || cls.includes("TERMINALE")) {
    
    // Terminale G2
    if (cls.includes("G2")) {
      return [
        EXAM_FEES_CONFIG.BAC,
        EXAM_FEES_CONFIG.BEP_COM,
        EXAM_FEES_CONFIG.CAP_COM,
      ];
    }

    // Terminales Industrielles (F2, F3, F4, etc.)
    const isIndustrial = ["CIVIL", "MVA", "ELEC", "GENIE", "F2", "F3", "F4", "MEM"].some(kw => cls.includes(kw));
    if (isIndustrial) {
      return [
        EXAM_FEES_CONFIG.BAC,
        EXAM_FEES_CONFIG.BEP_INDUS,
        EXAM_FEES_CONFIG.CAP_INDUS,
      ];
    }

    // Terminale D et A (uniquement BAC)
    return [EXAM_FEES_CONFIG.BAC];
  }

  // Par défaut, aucun examen
  return [];
};
// Configuration centralisée de l'établissement
const SCHOOL_CONFIG = {
  name: "LYCÉE TECHNIQUE BETHEL",
  subTitle: "ENSEIGNEMENT TECHNIQUE INDUSTRIEL ET COMMERCIAL",
  motto: "LE TEMPLE DU SAVOIR",
  address: "06 BP 9047 Ouagadougou 06",
  phone: "+(226) 06 71 73 73 / 70 16 66 97",
  email: "ltbethel@yahoo.fr",
  logoUrl: "/logo.jpeg"
};

const EXTRA_FEES = {
  INSCRIPTION_FEE: 5000,
  PAPER_RAME_FEE: 3500,
  DORTOIR_FEE: 35000,
};

const EXAM_FEES = {
  BAC: 17000,
  BEP_INDUSTRIEL: 9000,
  CAP_INDUSTRIEL: 9000,
  BEP_COMMERCIAL: 6500,
  CAP_COMMERCIAL: 6500,
  BEPC: 4500,
};


const UNIFORM_PRICES = [
  { id: "tee_shirt", label: "Tee-shirt", price: 2000 },
  { id: "lacoste", label: "Lacoste", price: 2500 },
  { id: "pagne_chemise", label: "Pagne chemise (Faso Danfani)", price: 6000 },
  { id: "tissu", label: "Tissu (pantalon ou jupe)", price: 1500 },
];
const isDortoirPayment = (p) =>
  Boolean(
    p?.notes &&
    p.notes.includes("Paiement Dortoir Indépendant")
  );

const isUniformPayment = (p) =>
  Boolean(p?.notes && p.notes.includes("Tenues:"));

const isExamPayment = (p) =>
  Boolean(p?.notes && p.notes.includes("Dossiers:"));

const isIndependentAnnexPayment = (p) =>
  isDortoirPayment(p) || isUniformPayment(p) || isExamPayment(p);

const getUniformDetailsFromNotes = (notes = "") => {
  const match = notes.match(/Tenues:\s*(.*?)\s*\((?:[\d\s.,]+)\s*CFA\)/i);
  if (!match) return [];

  return match[1]
    .split(/,\s*/)
    .map((entry) => {
      const detailMatch = entry.match(/^(\d+)x\s*(.*?)\s*:\s*([\d\s.,]+)\s*CFA$/i);
      if (!detailMatch) return null;

      const quantity = parseInt(detailMatch[1], 10) || 0;
      const label = detailMatch[2].trim();
      const total = parseInt(detailMatch[3].replace(/[\s.]/g, "").replace(",", ""), 10) || 0;
      const priceItem = UNIFORM_PRICES.find((item) =>
        label.toLowerCase().startsWith(item.label.toLowerCase())
      );

      return {
        label,
        quantity,
        unitPrice: priceItem?.price || (quantity > 0 ? Math.round(total / quantity) : 0),
        total,
      };
    })
    .filter(Boolean);
};
const getExamDetailsFromNotes = (notes = "") => {
  const match = notes.match(/Dossiers:\s*(.*?)\s*\((?:[\d\s.,]+)\s*CFA\)/i);
  if (!match) return [];

  return match[1]
    .split(/,\s*/)
    .map((entry) => {
      const detailMatch = entry.match(/^(.*?)\s*:\s*([\d\s.,]+)\s*CFA$/i);
      if (!detailMatch) return null;

      return {
        label: detailMatch[1].trim(),
        total: parseInt(detailMatch[2].replace(/[\s.]/g, "").replace(",", ""), 10) || 0,
      };
    })
    .filter(Boolean);
};

// ✅ Supabase limite le nombre de lignes par réponse : on charge tout, bloc par bloc
const fetchAllRows = async (table, columns, orderColumn) => {
  const rows = [];
  while (true) {
    let query = supabase.from(table).select(columns);
    if (orderColumn !== "id") query = query.order(orderColumn, { ascending: false });
    const { data, error } = await query
      .order("id", { ascending: false })
      .range(rows.length, rows.length + 999);
    if (error) return { data: null, error };
    if (!data || data.length === 0) return { data: rows, error: null };
    rows.push(...data);
  }
};

// ✅ Argent du dortoir contenu dans un paiement (avance ou paiement complet)
const getDortoirAmount = (p) => {
  const montantSaisi = Number(p?.montant_dortoir) || 0;
  if (montantSaisi > 0) return montantSaisi;
  if (!isDortoirPayment(p)) return 0;
  // Ancien paiement sans montant_dortoir : on retire les tenues et les dossiers
  const autres = [...getUniformDetailsFromNotes(p.notes || ""), ...getExamDetailsFromNotes(p.notes || "")]
    .reduce((acc, item) => acc + item.total, 0);
  return Math.max(0, (parseInt(p.amount || p.montant || 0, 10) || 0) - autres);
};

// ✅ Reste du dortoir au moment d'un reçu donné
const getResteDortoir = (recu, tousLesPaiements) => {
  const avant = tousLesPaiements
    .filter(p =>
      String(p.student_id) === String(recu.student_id) &&
      p.academic_year === recu.academic_year &&
      !p.is_cancelled &&
      Number(p.id) < Number(recu.id))
    .reduce((sum, p) => sum + getDortoirAmount(p), 0);
  return Math.max(0, EXTRA_FEES.DORTOIR_FEE - avant - getDortoirAmount(recu));
};

// ✅ Affectés BEP 1 / BEP 2 Génie Civil uniquement : 100 000 F au 1er versement, puis reste libre
const isAffecteBepGenieCivil = (student) => {
  const cls = String(student?.classe || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return student?.is_affecte_etat === true && /\bBEP\s*[12](?!\d)/.test(cls) && cls.includes("GENIE CIVIL");
};
const BEP_GC_AFFECTE = { total: 130000, v1: 100000 };

// Répartition selon les paiements réels : 100 000 F, puis 2e versement, puis le 3e
const repartirBepGcAffecte = (paiements, totalDu) => {
  const v1 = Math.min(BEP_GC_AFFECTE.v1, totalDu);
  let payeT1 = 0, payeT2 = 0, payeT3 = 0;
  [...paiements].sort((a, b) => Number(a.id) - Number(b.id)).forEach((p) => {
    const frais = (p.paye_inscription ? EXTRA_FEES.INSCRIPTION_FEE : 0) + (p.paye_rame ? EXTRA_FEES.PAPER_RAME_FEE : 0);
    let argent = Math.max(0, (parseInt(p.amount || p.montant || 0, 10) || 0) - frais);
    argent = Math.min(argent, totalDu - payeT1 - payeT2 - payeT3);
    const pourT1 = Math.min(argent, v1 - payeT1);
    payeT1 += pourT1;
    argent -= pourT1;
    if (argent > 0) {
      if (payeT2 === 0) payeT2 = argent;
      else payeT3 += argent;
    }
  });
  return { payeT1, payeT2, payeT3 };
};

const formatNomPrenom = (nom = "", prenom = "") => {
  const nomFormatted = nom.trim().toUpperCase();
  const prenomFormatted = prenom
    .trim()
    .toLowerCase()
    .replace(/(^\w|\s\w)/g, (m) => m.toUpperCase());
  return { nomFormatted, prenomFormatted };
};
// Grille tarifaire officielle (hors Energie Solaire, Informatique et Dessin Bâtiment)
export const SCHOOL_FEES_CONFIG = {
  // ÉLECTRONIQUE / ÉLECTROTECHNIQUE
  "CAP 1": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "CAP 2": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "CAP 3": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "BEP 1 EL": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "BEP 2 EL": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "TLE F2": { v1: 100000, v2: 35000, v3: 30000, total: 165000 },
  "TLE F3": { v1: 100000, v2: 35000, v3: 30000, total: 165000 },
  "BAC-PRO EL": { v1: 140000, v2: 40000, v3: 40000, total: 220000 },

  // GÉNIE CIVIL
  "BEP 1 GC": { v1: 100000, v2: 50000, v3: 50000, total: 200000 },
  "BEP 2 GC": { v1: 100000, v2: 50000, v3: 50000, total: 200000 },
  "TLE F4": { v1: 110000, v2: 50000, v3: 50000, total: 210000 },
  "BAC-PRO GC": { v1: 140000, v2: 40000, v3: 40000, total: 220000 },

  // MÉCANIQUE AUTO (MVA)
  "CAP MVA": { v1: 100000, v2: 25000, v3: 25000, total: 150000 },
  "BEP 1 MVA": { v1: 100000, v2: 35000, v3: 30000, total: 165000 },
  "BEP 2 MVA": { v1: 100000, v2: 35000, v3: 30000, total: 165000 },
  "BAC-PRO MVA": { v1: 100000, v2: 60000, v3: 60000, total: 220000 },

  // COMPTABILITÉ
  "BEP 1 AB": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },
  "BEP 2 AB": { v1: 50000, v2: 30000, v3: 30000, total: 110000 },
  "TLE G2": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },

  // ENSEIGNEMENT GÉNÉRAL
  "6EME": { v1: 35000, v2: 20000, v3: 15000, total: 70000 },
  "5EME": { v1: 35000, v2: 20000, v3: 15000, total: 70000 },
  "4EME": { v1: 40000, v2: 20000, v3: 20000, total: 80000 },
  "3EME": { v1: 50000, v2: 20000, v3: 20000, total: 90000 },
  "2ND AC": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },
  "1ERE D": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },
  "1ERE A": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },
  "TLE D": { v1: 50000, v2: 25000, v3: 25000, total: 100000 },
  "TLE A": { v1: 50000, v2: 25000, v3: 25000, total: 100000 }
};
export const getExactInstallments = (studentClass = "", totalScolariteFixe = 0) => {
  if (!studentClass) {
    return {
      v1: Math.round(totalScolariteFixe * 0.5),
      v2: Math.round(totalScolariteFixe * 0.25),
      v3: Math.round(totalScolariteFixe * 0.25),
      total: totalScolariteFixe
    };
  }

  // ✅ La formule magique pour enlever les accents
  const clsUpper = String(studentClass).toUpperCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  
  // ✅ LA LIGNE QUI MANQUAIT (c'est elle qui causait l'erreur)
  let foundKey = null;

  // ==========================================
  // 1. ÉLECTRONIQUE / ÉLECTROTECHNIQUE
  // ==========================================
  if (clsUpper.includes("CAP") && (clsUpper.includes("EL") || clsUpper.includes("ELECTRO"))) {
    foundKey = "CAP 1";
  } else if (clsUpper.includes("BEP 1") && (clsUpper.includes("EL") || clsUpper.includes("ELECTRO"))) {
    foundKey = "BEP 1 EL";
  } else if (clsUpper.includes("BEP 2") && (clsUpper.includes("EL") || clsUpper.includes("ELECTRO"))) {
    foundKey = "BEP 2 EL";
  } else if (clsUpper.includes("TLE F2") || clsUpper.includes("TF2")) {
    foundKey = "TLE F2";
  } else if (clsUpper.includes("TLE F3") || clsUpper.includes("TF3")) {
    foundKey = "TLE F3";
  } else if (clsUpper.includes("BAC-PRO") && (clsUpper.includes("EL") || clsUpper.includes("ELECTRO"))) {
    foundKey = "BAC-PRO EL";
  }

  // ==========================================
  // 2. GÉNIE CIVIL
  // ==========================================
  else if (clsUpper.includes("CAP") && (clsUpper.includes("CIVIL") || clsUpper.includes("GC"))) {
    foundKey = "CAP 1";
  } else if (clsUpper.includes("BEP 1") && (clsUpper.includes("CIVIL") || clsUpper.includes("GC"))) {
    foundKey = "BEP 1 GC";
  } else if (clsUpper.includes("BEP 2") && (clsUpper.includes("CIVIL") || clsUpper.includes("GC"))) {
    foundKey = "BEP 2 GC";
  } else if (clsUpper.includes("TLE F4") || clsUpper.includes("TF4")) {
    foundKey = "TLE F4";
  } else if (clsUpper.includes("BAC-PRO") && (clsUpper.includes("CIVIL") || clsUpper.includes("GC"))) {
    foundKey = "BAC-PRO GC";
  }

  // ==========================================
  // 3. MÉCANIQUE AUTO (MVA)
  // ==========================================
  else if (clsUpper.includes("CAP") && clsUpper.includes("MVA")) {
    foundKey = "CAP MVA";
  } else if (clsUpper.includes("BEP 1") && clsUpper.includes("MVA")) {
    foundKey = "BEP 1 MVA";
  } else if (clsUpper.includes("BEP 2") && clsUpper.includes("MVA")) {
    foundKey = "BEP 2 MVA";
  } else if (clsUpper.includes("BAC-PRO") && clsUpper.includes("MVA")) {
    foundKey = "BAC-PRO MVA";
  }

  // ==========================================
  // 4. COMPTABILITÉ
  // ==========================================
  else if (clsUpper.includes("BEP 1") && (clsUpper.includes("COMPTA") || clsUpper.includes("AB3") || clsUpper.includes("ACC"))) {
    foundKey = "BEP 1 AB";
  } else if (clsUpper.includes("BEP 2") && (clsUpper.includes("COMPTA") || clsUpper.includes("AB3") || clsUpper.includes("ACC"))) {
    foundKey = "BEP 2 AB";
  } else if (clsUpper.includes("TLE G2") || clsUpper.includes("TL G2")) {
    foundKey = "TLE G2";
  }

  // ==========================================
  // 5. ENSEIGNEMENT GÉNÉRAL
  // ==========================================
  else if (clsUpper.includes("6EME")) {
    foundKey = "6EME";
  } else if (clsUpper.includes("5EME")) {
    foundKey = "5EME";
  } else if (clsUpper.includes("4EME")) {
    foundKey = "4EME";
  } else if (clsUpper.includes("3EME")) {
    foundKey = "3EME";
  } else if (clsUpper.includes("2ND AC") || clsUpper.includes("2NDE")) {
    foundKey = "2ND AC";
  } else if (clsUpper.includes("1ERE D") || clsUpper.includes("1ERE A") || clsUpper.includes("TLE D") || clsUpper.includes("TLE A")) {
    foundKey = "TLE D"; 
  }

  // ==========================================
  // 6. RECHERCHE DE SECOURS
  // ==========================================
  if (!foundKey) {
    foundKey = Object.keys(SCHOOL_FEES_CONFIG).find((key) =>
      clsUpper.includes(key) || key.includes(clsUpper)
    );
  }

    if (foundKey && SCHOOL_FEES_CONFIG[foundKey]) {
    const standardFees = SCHOOL_FEES_CONFIG[foundKey];
    
    // ✅ Si le prix de l'élève est différent du prix standard (ex: élève affecté), 
    // on calcule des tranches proportionnelles
    if (totalScolariteFixe > 0 && totalScolariteFixe !== standardFees.total) {
      return {
        v1: Math.round(totalScolariteFixe * 0.5),
        v2: Math.round(totalScolariteFixe * 0.25),
        v3: Math.round(totalScolariteFixe * 0.25),
        total: totalScolariteFixe
      };
    }
    
    return standardFees;
  }

  // Si la classe est inconnue
  return {
    v1: Math.round(totalScolariteFixe * 0.5),
    v2: Math.round(totalScolariteFixe * 0.25),
    v3: Math.round(totalScolariteFixe * 0.25),
    total: totalScolariteFixe
  };
};
export default function Payments() {
  const [activeTab, setActiveTab] = useState("historique");
  const [students, setStudents] = useState([]);
  const [payments, setPayments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  // ✅ Élèves qui ont apporté la rame physique (aucun argent en caisse)
  const [rameApportees, setRameApportees] = useState([]);
  const [rameDisponible, setRameDisponible] = useState(false);
  const [isSavingRame, setIsSavingRame] = useState(false);
    const [searchTermAudit, setSearchTermAudit] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [filterImpayeType, setFilterImpayeType] = useState("Tous");
  // Année scolaire active : 2026-2027 par défaut
  const [academicYear, setAcademicYear] = useState("2026-2027");

  // Utilisateur connecté réel
  const [currentUser, setCurrentUser] = useState({
    id: null,
    nom: "Utilisateur",
    role: "secretaire"
  });
  const getAgentNameFromNotes = (notes = "") => {
  const match = notes.match(/Agent:\s*([^|\]]+)/i);
  return match ? match[1].trim() : "Inconnu";
};

  // Recherche & Filtres Historique
  const [searchTermHistory, setSearchTermHistory] = useState("");
  const [filterClassHistory, setFilterClassHistory] = useState("Tous");
  const [filterPeriodHistory, setFilterPeriodHistory] = useState("tous");

  // Pagination
  const [currentPageHistory, setCurrentPageHistory] = useState(1);
  const [currentPageImpayes, setCurrentPageImpayes] = useState(1);
  const [currentPageExonerations, setCurrentPageExonerations] = useState(1);
  const itemsPerPage = 10;

  // Recherche & Filtres Impayés
  const [searchTermStudent, setSearchTermStudent] = useState("");
  const [searchTermImpayes, setSearchTermImpayes] = useState("");
    const [viewMode, setViewMode] = useState("registre");
  const [filterClassImpayes, setFilterClassImpayes] = useState("Tous");
  const [caisseDate, setCaisseDate] = useState(new Date().toISOString().split('T')[0]);

  // Modaux
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  const [paymentToCancel, setPaymentToCancel] = useState(null);
  const [cancelReason, setCancelReason] = useState("");

  // Formulaire de paiement
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentMode, setPaymentMode] = useState("Espèces");
  const [payInscription, setPayInscription] = useState(true);
  const [payPaperRame, setPayPaperRame] = useState(false);
  const [payDortoir, setPayDortoir] = useState(false);
  const [alreadyPaidDortoirHistory, setAlreadyPaidDortoirHistory] = useState(0);
  const [examSelections, setExamSelections] = useState([]);
  // Gestion indépendante des quantités pour les tenues
  const [uniformQuantities, setUniformQuantities] = useState({
    tee_shirt: 0,
    lacoste: 0,
    pagne_chemise: 0,
    tissu: 0,
  });

  // Calcul du sous-total des tenues
  const totalTenues = UNIFORM_PRICES.reduce((acc, item) => {
    const qty = parseInt(uniformQuantities[item.id] || 0, 10);
    return acc + (qty * item.price);
  }, 0);

  // ✅ CORRECTION : selectedStudent est maintenant déclaré ICI, avant d'être utilisé
  const selectedStudent = students.find(
    (s) => String(s.id) === String(selectedStudentId)
  );

  const examOptions = getExamOptionsByClass(selectedStudent?.classe || selectedStudent?.class_name || "");
  const totalDossiers = examOptions
  .filter((exam) => examSelections.includes(exam.label) || examSelections.includes(exam.id))
  .reduce((sum, exam) => sum + exam.price, 0);

  // Fonction pour mettre à jour la quantité d'une tenue
  const handleUniformChange = (id, value) => {
    const qty = Math.max(0, parseInt(value, 10) || 0);
    setUniformQuantities((prev) => ({ ...prev, [id]: qty }));
  };
  const [paymentNote, setPaymentNote] = useState("");

  useEffect(() => {
    if (totalDossiers > 0 && totalTenues === 0 && !payDortoir) {
      setAmount(String(totalDossiers));
    }
  }, [totalDossiers, totalTenues, payDortoir]);

  // Remises & bourses
  const [customReductions, setCustomReductions] = useState({});

  useEffect(() => {
    const fetchUserAndData = async () => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (session) {
          const userId = session.user.id;
          const { data: profileData, error: profileErr } = await supabase
            .from("profiles")
            .select("full_name, role")
            .eq("id", userId)
            .single();

          if (profileErr) {
            console.warn("Profil non trouvé dans la table profiles, utilisation par défaut.");
          }

          setCurrentUser({
            id: userId,
            nom: profileData?.full_name || session.user.email || "Utilisateur",
            role: profileData?.role || "secretaire"
          });
        }

        const { data: stData, error: stErr } = await fetchAllRows(
          "students", "id, matricule, nom, prenom, classe, is_affecte_etat, created_at", "id"
        );

        if (stErr) throw stErr;

        const { data: payData, error: payErr } = await fetchAllRows("payments", `
            *,
            students(
              id,
              matricule,
              nom,
              prenom,
              classe,
              is_affecte_etat,
              created_at
            )
          `, "created_at");

        if (payErr) throw payErr;

               const { data: logData, error: logErr } = await supabase
          .from("audit_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(5000); // ✅ On charge jusqu'à 5000 logs pour avoir tout l'historique

        if (logErr) throw logErr;

        if (stData) setStudents(stData);
        if (payData) setPayments(payData);
        if (logData) setAuditLogs(logData);

        const { data: rameData, error: rameErr } = await fetchAllRows("rame_apportee", "*", "id");
        if (rameErr) {
          console.error("Erreur de chargement des rames apportées :", rameErr);
          setErrorMessage("Les rames apportées n'ont pas pu être chargées : les montants « Reste » peuvent être faux.");
        } else {
          setRameApportees(rameData);
          setRameDisponible(true);
        }
      } catch (err) {
        console.error("Erreur de chargement Supabase :", err);
        setErrorMessage("Impossible de charger les données depuis le serveur. Vérifiez votre connexion internet.");
      }
      setLoading(false);
    };

    fetchUserAndData();
  }, []);

  // Détecter automatiquement si l'élève a déjà payé l'inscription ou la rame lors de l'ouverture ou du changement d'élève
  useEffect(() => {
  if (selectedStudentId) {
    const studentPayments = payments.filter(
      (p) => String(p.student_id) === String(selectedStudentId) && 
             !p.is_cancelled && 
             (p.academic_year ? p.academic_year === academicYear : true)
    );

    const alreadyPaidInscription = studentPayments.some(p => p.paye_inscription === true);
    const alreadyPaidRame = studentPayments.some(p => p.paye_rame === true);
    const dortoirDejaPaye = studentPayments.reduce((sum, p) => sum + getDortoirAmount(p), 0);

    // On met à jour le state global (déclaré plus haut avec useState)
    setAlreadyPaidDortoirHistory(dortoirDejaPaye);

    // Si déjà payé, on décoche par défaut pour éviter de les compter
    setPayInscription(!alreadyPaidInscription);
    setPayPaperRame(alreadyPaidRame ? false : false);
    setPayDortoir(false);
  }
}, [selectedStudentId, academicYear, payments]);
 

  const recordAuditLog = async (actionType, detailsText) => {
    try {
      await supabase.from("audit_logs").insert([{
        user_name: currentUser.nom,
        role: currentUser.role,
        action: actionType,
        details: detailsText
      }]);
      const { data: logData } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(5000);
      if (logData) setAuditLogs(logData);
    } catch (e) {
      console.error("Erreur log d'audit :", e);
    }
  };

  // ❌ (l'ancienne déclaration de selectedStudent qui était ici a été supprimée,
  // elle se trouve maintenant plus haut)

  const checkIsAffected = (student) => student?.is_affecte_etat === true;

  const getFeeDetails = (student) => {
    if (!student || !student.classe) return { tr1: 100000, tr2: 25000, tr3: 25000, total: 150000, baseTotal: 150000, reduction: 0 };
    const cls = student.classe.toUpperCase();
    const isAffected = checkIsAffected(student);

    let baseTotal = 150000;
    let tr1 = 100000, tr2 = 25000, tr3 = 25000;

          if (isAffected) {
      if (isAffecteBepGenieCivil(student)) {
        tr1 = BEP_GC_AFFECTE.v1; tr2 = BEP_GC_AFFECTE.total - BEP_GC_AFFECTE.v1; tr3 = 0; baseTotal = BEP_GC_AFFECTE.total;
      } else if (cls.includes("ACC") || cls.includes("COMPTA") || cls.includes("AB3") || cls.includes("G2")) {
        tr1 = 25000; tr2 = 12500; tr3 = 12500; baseTotal = 50000;
      } else if (cls.includes("CAP") || cls.includes("AP")) {
        tr1 = 50000; tr2 = 25000; tr3 = 25000; baseTotal = 100000;
      } else if (cls.includes("GÉNIE CIVIL") || cls.includes("GENIE CIVIL") || cls.includes("F4")) {
        tr1 = 80000; tr2 = 30000; tr3 = 30000; baseTotal = 140000;
      } else if (cls.includes("BAC-PRO") && cls.includes("MVA")) {
        tr1 = 100000; tr2 = 25000; tr3 = 25000; baseTotal = 150000;
      } else {
        tr1 = 50000; tr2 = 25000; tr3 = 25000; baseTotal = 100000;
      }
    } else { 
      // Correction spécifique pour le Second Cycle Général : 2nd AC, 1ère A/D et Terminale A/D (100 000 F)
      if (
        cls.includes("2ND AC") || cls.includes("2NDE AC") ||
        cls.includes("1ERE A") || cls.includes("1ERE D") || cls.includes("1ÈRE A") || cls.includes("1ÈRE D") ||
        cls.includes("TLE A")  || cls.includes("TLE D")  || cls.includes("TERMINALE A") || cls.includes("TERMINALE D")
      ) {
        tr1 = 50000; tr2 = 25000; tr3 = 25000; baseTotal = 100000;
      }
      else if (cls.includes("TF2") || cls.includes("F2") || cls.includes("F3")) { 
        tr1 = 100000; tr2 = 35000; tr3 = 30000; baseTotal = 165000; 
      }
      else if (cls.includes("CAP") || cls.includes("AP")) { tr1 = 100000; tr2 = 25000; tr3 = 25000; baseTotal = 150000; }
            else if (cls.includes("MVA") && cls.includes("BEP")) { tr1 = 100000; tr2 = 35000; tr3 = 30000; baseTotal = 165000; }
      else if (cls.includes("BAC-PRO") && (cls.includes("ÉLECTRO") || cls.includes("ELECTRO"))) { tr1 = 140000; tr2 = 40000; tr3 = 40000; baseTotal = 220000; }
            else if (cls.includes("BAC-PRO") && cls.includes("MVA")) { tr1 = 100000; tr2 = 60000; tr3 = 60000; baseTotal = 220000; }
      else if (cls.includes("GÉNIE CIVIL") || cls.includes("GENIE CIVIL")) {
        if (cls.includes("TLE")) { tr1 = 110000; tr2 = 50000; tr3 = 50000; baseTotal = 210000; }
        else if (cls.includes("BAC-PRO")) { tr1 = 140000; tr2 = 40000; tr3 = 40000; baseTotal = 220000; }
        else { tr1 = 100000; tr2 = 50000; tr3 = 50000; baseTotal = 200000; }
      } else if (cls.includes("COMPTABILITÉ") || cls.includes("COMPTABILITE") || cls.includes("G2") || cls.includes("AB3") || cls.includes("ACC")) {
        if (cls.includes("BEP 2") || cls.includes("BEP2")) { tr1 = 50000; tr2 = 30000; tr3 = 30000; baseTotal = 110000; }
        else { tr1 = 50000; tr2 = 25000; tr3 = 25000; baseTotal = 100000; }
      } else if (cls.includes("3ÈME") || cls.includes("3EME")) { tr1 = 50000; tr2 = 20000; tr3 = 20000; baseTotal = 90000; }
      else if (cls.includes("4ÈME") || cls.includes("4EME")) { tr1 = 40000; tr2 = 20000; tr3 = 20000; baseTotal = 80000; }
      else if (cls.includes("5ÈME") || cls.includes("5EME") || cls.includes("6ÈME") || cls.includes("6EME")) { tr1 = 35000; tr2 = 20000; tr3 = 15000; baseTotal = 70000; }
    }

    const reduction = customReductions[student.id] || 0;
    const finalTotal = Math.max(0, baseTotal - reduction);

    return { tr1, tr2, tr3, total: finalTotal, baseTotal, reduction };
};

  const fees = selectedStudent ? getFeeDetails(selectedStudent) : { tr1: 0, tr2: 0, tr3: 0, total: 0, baseTotal: 0, reduction: 0 };
  
  // Vérification si déjà payé dans l'historique global pour l'affichage dynamique
  const activeStudentPayments = payments.filter(
  (p) =>
    String(p.student_id) === String(selectedStudentId) &&
    !p.is_cancelled &&
    !isIndependentAnnexPayment(p) &&
    (p.academic_year ? p.academic_year === academicYear : true)
);
  const alreadyPaidInscriptionHistory = activeStudentPayments.some(p => p.paye_inscription === true);
  const alreadyPaidRameHistory = activeStudentPayments.some(p => p.paye_rame === true);

  const totalInscription = (payInscription && !alreadyPaidInscriptionHistory) ? EXTRA_FEES.INSCRIPTION_FEE : 0;
  const findRameApportee = (studentId) =>
    rameApportees.find(r => String(r.student_id) === String(studentId) && r.academic_year === academicYear);
  const rameDejaApportee = Boolean(selectedStudentId && findRameApportee(selectedStudentId));

  // ✅ Marquer (ou retirer) « Rame apportée » sans créer de paiement
  const toggleRameApportee = async () => {
    if (isSavingRame || !selectedStudent || !rameDisponible) return;
    const existante = findRameApportee(selectedStudentId);
    const nomEleve = `${selectedStudent.nom || ""} ${selectedStudent.prenom || ""}`;
    const question = existante
      ? `Retirer « Rame apportée » pour ${nomEleve} (${academicYear}) ?`
      : `Confirmer : ${nomEleve} a apporté sa rame (${academicYear}) ? Aucun paiement ne sera créé.`;
    if (!window.confirm(question)) return;
    setIsSavingRame(true);
    try {
      if (existante) {
        const { data, error } = await supabase.from("rame_apportee").delete().eq("id", existante.id).select();
        if (error) throw error;
        if (!data || data.length === 0) throw new Error("Suppression non effectuée (droits ou donnée déjà retirée). Actualisez la page.");
        setRameApportees(prev => prev.filter(r => r.id !== existante.id));
      } else {
        const { data, error } = await supabase
          .from("rame_apportee")
          .insert([{ student_id: selectedStudentId, academic_year: academicYear, marked_by: currentUser.nom }])
          .select();
        if (error) throw error;
        setRameApportees(prev => [...prev, ...data]);
        setPayPaperRame(false);
      }
      await recordAuditLog(
        existante ? "RAME_APPORTEE_RETIREE" : "RAME_APPORTEE",
        `${nomEleve} (${academicYear})`
      );
    } catch (err) {
      alert("Erreur pour la rame apportée : " + err.message);
    } finally {
      setIsSavingRame(false);
    }
  };

  const totalRame = (payPaperRame && !alreadyPaidRameHistory && !rameDejaApportee) ? EXTRA_FEES.PAPER_RAME_FEE : 0;
  
  // LE TOTAL ATTENDU GLOBAL INCLUT TOUJOURS LA SCOLARITÉ + FRAIS FIXES ANNUELS DE BASE
// ✅ Même règle que le registre : droits toujours dus, rame due sauf si apportée (et non payée)
const totalAttendu = fees.total + EXTRA_FEES.INSCRIPTION_FEE +
  (rameDejaApportee && !alreadyPaidRameHistory ? 0 : EXTRA_FEES.PAPER_RAME_FEE);
  const totalDejaPaye = activeStudentPayments.reduce(
    (sum, p) => sum + parseInt(p.amount || p.montant || 0, 10),
    0
  );
// --- NOUVEAU BLOC DE CALCUL POUR LA SCOLARITÉ PURE ---
// On isole les frais annexes déjà payés pour ne pas les compter dans la scolarité
const fraisAnnexesDejaPayes = activeStudentPayments.reduce((sum, p) => {
  let annexes = 0;
  if (p.paye_inscription) annexes += 5000;
  if (p.paye_rame) annexes += 3500;
  return sum + annexes;
}, 0);

// Scolarité pure déjà payée (le total versé moins les frais annexes)

// 1. Déclaration de versementActuel
const versementActuel = parseInt(amount, 10) || 0;

// 2. Identification de l'élève
const studentData = typeof currentStudent !== 'undefined' ? currentStudent : (typeof selectedStudent !== 'undefined' ? selectedStudent : null);

// 3. Obtention de la scolarité totale fixe
const totalScolariteFixe = (typeof fees !== 'undefined' && fees?.total) ? fees.total : ((typeof feeInfo !== 'undefined' && feeInfo?.total) ? feeInfo.total : 0);

// 4. Calcul des frais annexes déjà réglés
const regFeePaid = studentData?.registration_fee_paid ? 5000 : 0;
const paperFeePaid = studentData?.paper_fee_paid ? 3500 : 0;
const totalAnnexesPayees = regFeePaid + paperFeePaid;

// 5. Isolation de la scolarité pure déjà payée
const scolaritePurePayee = Math.max(0, totalDejaPaye - fraisAnnexesDejaPayes);
// 6. Calcul du vrai reste à payer avant le versement du jour
const resteActuelAvantPaiement = Math.max(0, totalScolariteFixe - scolaritePurePayee);

// 7. CALCULS POUR L'AFFICHAGE EN TEMPS RÉEL (SIMULATION DU VERSEMENT)
const hasIndependentAnnexSelection = (typeof totalTenues !== 'undefined' ? totalTenues : 0) > 0 || (typeof payDortoir !== 'undefined' && payDortoir) || (typeof totalDossiers !== 'undefined' && totalDossiers > 0);

// Un paiement de tenue ou de dortoir ne doit JAMAIS toucher à la scolarité
const deductionScolarite = hasIndependentAnnexSelection ? 0 : versementActuel;
const nouveauCumul = scolaritePurePayee + deductionScolarite;
const resteAPayer = Math.max(0, totalAttendu - totalDejaPaye - deductionScolarite);

    // 2. FONCTION DE SOUMISSION DU PAIEMENT
  const handleAddPayment = async (e) => {
    e.preventDefault();

    // ✅ SÉCURITÉ 1 : Si une requête est déjà en cours, on ne fait rien
    if (isSubmitting) return;

    const versementActuel = parseInt(amount, 10) || 0;

    if (!selectedStudentId || versementActuel <= 0) {
      alert("Veuillez sélectionner un élève et saisir un montant valide.");
      return;
    }

    // ✅ SÉCURITÉ 2 : On bloque le bouton immédiatement
    setIsSubmitting(true);

    // 1. Calcul forcé des tenues
    let totalTenuesCalcule = 0;
    const uniformDetailsArr = [];

    if (uniformQuantities && typeof uniformQuantities === 'object') {
      UNIFORM_PRICES.forEach((item) => {
        const qte = parseInt(uniformQuantities[item.id] || 0, 10);
        if (qte > 0) {
          const sousTotal = qte * item.price;
          totalTenuesCalcule += sousTotal;
          uniformDetailsArr.push(
            `${qte}x ${item.label} : ${sousTotal.toLocaleString()} CFA`
          );
        }
      });
    }

    // 2. Détection d'un paiement indépendant (tenues et/ou dortoir)
    const currentStudentClass = selectedStudent?.classe || selectedStudent?.class_name || "";
    const currentExamOptions = getExamOptionsByClass(currentStudentClass);

    const selectedExamObjects = currentExamOptions.filter((exam) =>
      examSelections.some((sel) => 
        typeof sel === "object" ? sel?.label === exam.label || sel?.id === exam.id : sel === exam.label || sel === exam.id
      )
    );

    const selectedExamDetails = selectedExamObjects.map(
      (exam) => `${exam.label} : ${(exam.price || 0).toLocaleString()} CFA`
    );
    const totalDossiersCalcule = selectedExamObjects.reduce(
      (sum, exam) => sum + (exam.price || 0), 0
    );
    const hasIndependentAnnexSelection =
      totalTenuesCalcule > 0 || payDortoir || totalDossiersCalcule > 0;

    // ✅ Contrôles : dortoir et montant des frais indépendants
    const montantDortoirSaisi = Number(payDortoir) || 0;
    const resteDortoir = Math.max(0, EXTRA_FEES.DORTOIR_FEE - alreadyPaidDortoirHistory);
    if (!Number.isInteger(montantDortoirSaisi) || montantDortoirSaisi < 0 || montantDortoirSaisi > resteDortoir) {
      alert(`Montant du dortoir incorrect. Reste à payer pour le dortoir : ${resteDortoir.toLocaleString()} CFA.`);
      setIsSubmitting(false);
      return;
    }
    const totalFraisIndependants = montantDortoirSaisi + totalTenuesCalcule + totalDossiersCalcule;
    if (hasIndependentAnnexSelection && versementActuel !== totalFraisIndependants) {
      alert(`Pour le dortoir, les tenues et les dossiers, « Montant » doit être égal à ${totalFraisIndependants.toLocaleString()} CFA. Enregistrez la scolarité, l'inscription et la rame dans un paiement séparé.`);
      setIsSubmitting(false);
      return;
    }

    const deductionScolarite = hasIndependentAnnexSelection ? 0 : versementActuel;

    // 3. Calcul du cumul scolarité figé
    const fraisAnnexesDejaPayes = activeStudentPayments.reduce((sum, p) => {
      let annexes = 0;
      if (p.paye_inscription) annexes += 5000;
      if (p.paye_rame) annexes += 3500;
      return sum + annexes;
    }, 0);

    const scolaritePurePayee = parseInt(totalDejaPaye || 0, 10) - fraisAnnexesDejaPayes;
    const nouveauCumul = scolaritePurePayee + deductionScolarite;
    // Le montant inclut déjà les frais cochés
    const resteAPayer = Math.max(0, totalAttendu - totalDejaPaye - deductionScolarite);

    // 4. Notes et détails
    const extraDetails = [];
    if (payDortoir) {
      extraDetails.push(
        `Paiement Dortoir Indépendant : Dortoir (${montantDortoirSaisi.toLocaleString()} CFA)`
      );
    }
    if (uniformDetailsArr.length > 0) {
      extraDetails.push(
        `Tenues: ${uniformDetailsArr.join(", ")} (${totalTenuesCalcule.toLocaleString()} CFA)`
      );
    }
    if (selectedExamDetails.length > 0) {
      extraDetails.push(
        `Dossiers: ${selectedExamDetails.join(", ")} (${totalDossiersCalcule.toLocaleString()} CFA)`
      );
    }
    if (currentUser?.nom) extraDetails.push(`Agent: ${currentUser.nom}`);

    const detailsStr = extraDetails.length > 0 ? ` [${extraDetails.join(" | ")}]` : "";
    const finalNotes = paymentNote ? `${paymentNote}${detailsStr}` : detailsStr.trim();

    // 5. Envoi Supabase
    const newPaymentObj = {
      student_id: selectedStudentId,
      amount: versementActuel,
      mode: paymentMode,
      academic_year: academicYear,
      is_cancelled: false,
      total_exigible: totalAttendu,
      cumul_paye: parseInt(totalDejaPaye || 0, 10) + versementActuel,
      reste_a_payer: resteAPayer,
      paye_inscription: !hasIndependentAnnexSelection && payInscription && !alreadyPaidInscriptionHistory,
      paye_rame: !hasIndependentAnnexSelection && payPaperRame && !alreadyPaidRameHistory && !rameDejaApportee,
      paye_dortoir: montantDortoirSaisi > 0,
      montant_dortoir: montantDortoirSaisi,
      notes: finalNotes,
    };

    try {
      const { data, error } = await supabase
        .from("payments")
        .insert([newPaymentObj])
        .select("*, students(*)");

      if (error) throw error;

      if (data) {
        setIsModalOpen(false);
        setSelectedReceipt(data[0]);
        setReceiptModalOpen(true);
        setAmount("");
        setSelectedStudentId("");
        setSearchTermStudent("");
        setPaymentNote("");
        setPayInscription(true);
        setPayPaperRame(false);
        setPayDortoir(false);
        setExamSelections([]);
        setUniformQuantities({ tee_shirt: 0, lacoste: 0, pagne_chemise: 0, tissu: 0 });

        await recordAuditLog(
          "NOUVEAU_VERSEMENT", 
          `Encaissement de ${versementActuel.toLocaleString()} CFA (N° Transaction ${data[0].id}) par ${currentUser.nom} pour l'élève ID ${selectedStudentId} [Année: ${academicYear}]`
        );

        const { data: payData } = await fetchAllRows("payments", `*, students(id, matricule, nom, prenom, classe, is_affecte_etat, created_at)`, "created_at");
        if (payData) setPayments(payData);
      }
    } catch (error) {
      setErrorMessage("Erreur lors de l'enregistrement du paiement : " + error.message);
    } finally {
      // ✅ SÉCURITÉ 3 : On débloque le bouton, peu importe le résultat
      setIsSubmitting(false);
    }
  };

  const handleCancelPayment = async () => {
    if (!paymentToCancel || currentUser.role !== "admin") return;
    if (!cancelReason.trim()) {
      alert("Veuillez saisir un motif d'annulation obligatoirement.");
      return;
    }

    try {
      const { error } = await supabase
        .from("payments")
        .update({ 
          is_cancelled: true, 
          cancel_reason: cancelReason,
          cancelled_by: currentUser.nom,
          cancelled_at: new Date().toISOString()
        })
        .eq("id", paymentToCancel.id);

      if (error) throw error;

      await recordAuditLog(
        "ANNULATION_VERSEMENT", 
        `Annulation du reçu/transaction N° ${paymentToCancel.id} d'un montant de ${(paymentToCancel.amount || 0).toLocaleString()} CFA par ${currentUser.nom}. Motif : ${cancelReason}`
      );

      setCancelModalOpen(false);
      setPaymentToCancel(null);
      setCancelReason("");
      
      const { data: payData } = await fetchAllRows("payments", `*, students(id, matricule, nom, prenom, classe, is_affecte_etat, created_at)`, "created_at");
      if (payData) setPayments(payData);
    } catch (err) {
      setErrorMessage("Erreur lors de l'annulation du versement : " + err.message);
    }
  };

  const openReceipt = (payment) => {
    setSelectedReceipt(payment);
    setReceiptModalOpen(true);
  };

  const generatePDFReceipt = (p) => {
    const doc = new jsPDF({ unit: 'mm', format: 'a5' });
    const { nomFormatted, prenomFormatted } = formatNomPrenom(p.students?.nom, p.students?.prenom);
    const isDortoir = isDortoirPayment(p);
    const isTenue = isUniformPayment(p);
    const isExam = isExamPayment(p);
    const isIndependentAnnex = isIndependentAnnexPayment(p);
    const uniformDetails = getUniformDetailsFromNotes(p.notes || "");
    const examDetails = getExamDetailsFromNotes(p.notes || "");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(180, 83, 9);
    doc.text(SCHOOL_CONFIG.name, 74, 12, { align: "center" });
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(SCHOOL_CONFIG.subTitle, 74, 16, { align: "center" });
    
    doc.setFont("helvetica", "italic");
    doc.setTextColor(37, 99, 235);
    doc.text(SCHOOL_CONFIG.motto, 74, 20, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Adresse : ${SCHOOL_CONFIG.address} | Tél : ${SCHOOL_CONFIG.phone}`, 74, 25, { align: "center" });

    doc.setDrawColor(180, 83, 9);
    doc.setLineWidth(0.5);
    doc.line(10, 28, 138, 28);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(146, 64, 14);
    doc.text(`REÇU DE PAIEMENT N° ${p.id}`, 74, 34, { align: "center" });

    const bodyData = [
      ['Date :', p.created_at ? new Date(p.created_at).toLocaleDateString("en-GB") : "-"],
      ['Mode de règlement :', p.mode || "Espèces"],
      ['Matricule :', p.students?.matricule || "-"],
      ['Classe :', p.students?.classe || "-"],
      ['Élève :', `${nomFormatted} ${prenomFormatted}`],
    ];

    if (isIndependentAnnex) {
      if (isDortoir) {
        bodyData.push([
          'Article :',
          `Dortoir / Internat, montant versé : ${getDortoirAmount(p).toLocaleString()} CFA`
        ]);
        bodyData.push([
          'Reste à payer (dortoir) :',
          `${getResteDortoir(p, payments).toLocaleString()} CFA`
        ]);
      }

      if (isTenue) {
        uniformDetails.forEach((detail) => {
          bodyData.push([
            `Tenue (${detail.quantity}x) :`,
            `${detail.label} — ${detail.total.toLocaleString()} CFA`
          ]);
        });
      }

      if (isExam) {
        examDetails.forEach((detail) => {
          bodyData.push([
            'Frais de dossier :',
            `${detail.label} — ${detail.total.toLocaleString()} CFA`
          ]);
        });
      }

      bodyData.push([
        'Montant versé ce jour :',
        `${parseInt(p.amount || p.montant || 0, 10).toLocaleString()} CFA`
      ]);
      bodyData.push([
        'Scolarité :',
        'Montant et cumul de scolarité inchangés'
      ]);
      bodyData.push([
        'Reste à payer (scolarité) :',
        `${(p.reste_a_payer || 0).toLocaleString()} CFA`
      ]);
    } else {
      bodyData.push(['Total annuel à payer :', `${(p.total_exigible || 0).toLocaleString()} CFA`]);
      bodyData.push(['Montant Versé ce jour :', `${parseInt(p.amount || p.montant || 0, 10).toLocaleString()} CFA`]);
      bodyData.push(['Cumul Total Réglé :', `${(p.cumul_paye || 0).toLocaleString()} CFA`]);
      bodyData.push(['RESTE À PAYER :', `${(p.reste_a_payer || 0).toLocaleString()} CFA`]);
    }

    doc.autoTable({
      startY: 38,
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235] },
      body: bodyData,
      styles: { fontSize: 8, cellPadding: 2 },
    });

    const finalY = doc.lastAutoTable.finalY + 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(185, 28, 28);
    doc.text("Toute somme versee n'est plus restituable.", 74, finalY, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setTextColor(30, 41, 59);
    doc.text("La Comptabilite", 110, finalY + 12, { align: "center" });

    doc.save(`Recu_Paiement_${p.id}.pdf`);
  };

  const exportToCSV = () => {
    const headers = ["N° Transaction", "Date", "Statut", "Matricule", "Nom", "Prenom", "Classe", "Mode", "Montant", "Notes"];
    const rows = filteredPayments.map(p => {
      const { nomFormatted, prenomFormatted } = formatNomPrenom(p.students?.nom, p.students?.prenom);
      return [
        p.id,
        p.created_at ? new Date(p.created_at).toLocaleDateString("en-GB") : "",
        p.is_cancelled ? "ANNULÉ" : "VALIDE",
        p.students?.matricule || "",
        nomFormatted,
        prenomFormatted,
        p.students?.classe || "",
        p.mode || "Espèces",
        p.amount || p.montant || 0,
        `"${(p.notes || "").replace(/"/g, '""')}"`
      ];
    });

    let csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `historique_versements_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const classesList = ["Tous", ...new Set(students.map(s => s.classe ? s.classe.trim().toUpperCase() : "").filter(Boolean))];

  const filteredPayments = payments.filter((p) => {
    const search = searchTermHistory.toLowerCase();
    const nom = p.students?.nom?.toLowerCase() || "";
    const prenom = p.students?.prenom?.toLowerCase() || "";
    const matricule = p.students?.matricule?.toLowerCase() || "";
    const matchSearch = nom.includes(search) || prenom.includes(search) || matricule.includes(search);

    const pClasse = p.students?.classe ? p.students.classe.trim().toUpperCase() : "";
    const matchClass = filterClassHistory === "Tous" || pClasse === filterClassHistory;

    let matchPeriod = true;
    if (p.created_at) {
      const pDate = new Date(p.created_at);
      const today = new Date();
      if (filterPeriodHistory === "aujourdhui") {
        matchPeriod = pDate.toDateString() === today.toDateString();
      } else if (filterPeriodHistory === "mois") {
        matchPeriod = pDate.getMonth() === today.getMonth() && pDate.getFullYear() === today.getFullYear();
      } else if (filterPeriodHistory === "annee") {
        matchPeriod = pDate.getFullYear() === today.getFullYear();
      }
    }

    return matchSearch && matchClass && matchPeriod;
  });

  const totalPagesHistory = Math.ceil(filteredPayments.length / itemsPerPage) || 1;
  const currentDisplayedPayments = filteredPayments.slice((currentPageHistory - 1) * itemsPerPage, currentPageHistory * itemsPerPage);

  const totalFilteredAmount = filteredPayments
    .filter(p => !p.is_cancelled)
    .reduce((sum, p) => sum + parseInt(p.amount || p.montant || 0, 10), 0);

  const totalEncaisseGlobal = payments
    .filter(p => !p.is_cancelled)
    .reduce((sum, p) => sum + parseInt(p.amount || p.montant || 0, 10), 0);

  const statsParMode = payments
    .filter(p => !p.is_cancelled)
    .reduce((acc, p) => {
      const m = p.mode || "Espèces";
      acc[m] = (acc[m] || 0) + parseInt(p.amount || p.montant || 0, 10);
      return acc;
    }, {});

  const chartData = Object.entries(statsParMode).map(([mode, montant]) => ({
    name: mode,
    montant: montant
  }));

    const studentsStatusMap = students.map(st => {
    // 1. Calcul de l'argent versé pour la scolarité
    const stPays = payments.filter(
      p =>
        String(p.student_id) === String(st.id) &&
        !p.is_cancelled &&
        !isIndependentAnnexPayment(p)
    );
    const totalPaye = stPays.reduce(
      (sum, p) => sum + parseInt(p.amount || p.montant || 0, 10),
      0
    );
    const fDetails = getFeeDetails(st);
        // 1. Vérification des autres frais (On le fait AVANT le calcul du reste)
    const allStPays = payments.filter(p => String(p.student_id) === String(st.id) && !p.is_cancelled);
    const hasInscription = allStPays.some(p => p.paye_inscription === true);
    const hasRame = allStPays.some(p => p.paye_rame === true);
    let hasDortoir = allStPays.some(p => p.paye_dortoir === true || (p.notes && p.notes.includes("Dortoir")));
    let hasDossier = allStPays.some(p => p.notes && p.notes.includes("Dossiers:"));

    // 2. Calcul du reste en déduisant les frais annexes DÉJÀ payés
    // Rame apportée et non payée : rien à réclamer pour la rame
    const rameApportee = !hasRame && Boolean(findRameApportee(st.id));
    const totalExigibleSt = fDetails.total + EXTRA_FEES.INSCRIPTION_FEE + (rameApportee ? 0 : EXTRA_FEES.PAPER_RAME_FEE);
    // Le montant saisi inclut déjà les frais cochés : on ne les ajoute pas une 2e fois
    const reste = Math.max(0, totalExigibleSt - totalPaye);
    const fraisInclus = stPays.reduce(
      (sum, p) => sum +
        (p.paye_inscription ? EXTRA_FEES.INSCRIPTION_FEE : 0) +
        (p.paye_rame ? EXTRA_FEES.PAPER_RAME_FEE : 0),
      0
    );
    const scolaritePure = Math.max(0, totalPaye - fraisInclus);

    // 3. Répartition sur les tranches (On utilise totalPaye, la scolarité pure)
    const exactInstallments = getExactInstallments(st.classe || st.class_name, fDetails.total);
    const v1 = exactInstallments.v1 || 0;
    const v2 = exactInstallments.v2 || 0;
    const v3 = exactInstallments.v3 || 0;

    let resteArgent = scolaritePure;
    let payeT1 = Math.min(resteArgent, v1);
    resteArgent -= payeT1;
    let payeT2 = Math.min(resteArgent, v2);
    resteArgent -= payeT2;
    let payeT3 = Math.min(resteArgent, v3);
    if (isAffecteBepGenieCivil(st)) {
      ({ payeT1, payeT2, payeT3 } = repartirBepGcAffecte(stPays, fDetails.total));
    }

    // 4. Montants réels : Tenues, Dortoir et Frais de Dossier
    const montantTenues = allStPays.reduce((sum, p) => {
      if (!isUniformPayment(p)) return sum;
      const details = getUniformDetailsFromNotes(p.notes || "");
      const detailsSum = details.reduce((acc, item) => acc + item.total, 0);
      return sum + (detailsSum > 0 ? detailsSum : parseInt(p.amount || p.montant || 0, 10));
    }, 0);

    const montantDortoir = allStPays.reduce((sum, p) => sum + getDortoirAmount(p), 0);

    const montantDossier = allStPays.reduce((sum, p) => {
      if (!isExamPayment(p)) return sum;
      const details = getExamDetailsFromNotes(p.notes || "");
      const detailsSum = details.reduce((acc, item) => acc + item.total, 0);
      return sum + (detailsSum > 0 ? detailsSum : parseInt(p.amount || p.montant || 0, 10));
    }, 0);

     hasDortoir = montantDortoir > 0;
     hasDossier = montantDossier > 0;

    return {
      ...st,
      totalPaye,
      totalExigibleSt,
      reste,
      payeT1, payeT2, payeT3,
      hasInscription,
      hasRame,
      rameApportee,
      hasDortoir,
      hasDossier,
      montantTenues,
      montantDortoir,
      montantDossier
    };
});
const totalImpayesGlobal = studentsStatusMap.reduce((sum, s) => sum + (s.reste || 0), 0);
  // ✅ Filtrer par classe et par recherche (avec tri par classe)
  const filteredImpayes = studentsStatusMap.filter(s => {
    const sClasse = s.classe ? s.classe.trim().toUpperCase() : "";
    const matchClass = filterClassImpayes === "Tous" || sClasse === filterClassImpayes;
    const search = searchTermImpayes.toLowerCase();
    
    const matchSearch = (s.nom?.toLowerCase() || "").includes(search) || 
                        (s.prenom?.toLowerCase() || "").includes(search) || 
                        (s.matricule?.toLowerCase() || "").includes(search);

    return matchClass && matchSearch;
  }).sort((a, b) => {
    const classA = (a.classe || "").toUpperCase();
    const classB = (b.classe || "").toUpperCase();
    if (classA < classB) return -1;
    if (classA > classB) return 1;
    return (a.nom || "").localeCompare(b.nom || "");
  });

  // ✅ Dortoir et Dossier : uniquement les élèves qui ont payé
  const listeAffichee = filteredImpayes.filter(st => {
    if (viewMode === "dortoir") return st.montantDortoir > 0;
    if (viewMode === "dossier") return st.montantDossier > 0;
    return true;
  });
  const totalAnnexe = listeAffichee.reduce(
    (sum, st) => sum + (viewMode === "dortoir" ? st.montantDortoir : viewMode === "dossier" ? st.montantDossier : 0), 0
  );

  // ✅ Registre : même calcul pour chaque ligne et pour les totaux
  const sommeRegistre = (st) =>
    (st.payeT1 || 0) + (st.payeT2 || 0) + (st.payeT3 || 0) +
    (st.hasRame ? EXTRA_FEES.PAPER_RAME_FEE : 0) + (st.hasInscription ? EXTRA_FEES.INSCRIPTION_FEE : 0);
  const totauxRegistre = (liste) =>
    [
      (st) => st.payeT1 || 0,
      (st) => st.payeT2 || 0,
      (st) => st.payeT3 || 0,
      (st) => (st.hasRame ? EXTRA_FEES.PAPER_RAME_FEE : 0),
      (st) => (st.hasInscription ? EXTRA_FEES.INSCRIPTION_FEE : 0),
      sommeRegistre,
      (st) => st.totalExigibleSt,
      (st) => st.reste,
    ].map((valeur) => liste.reduce((sum, st) => sum + valeur(st), 0));

  // ✅ Pagination
  const totalPagesImpayes = Math.ceil(listeAffichee.length / itemsPerPage) || 1;
  const currentDisplayedImpayes = listeAffichee.slice((currentPageImpayes - 1) * itemsPerPage, currentPageImpayes * itemsPerPage);
  const totalPagesExonerations = Math.ceil(students.length / itemsPerPage) || 1;
  const currentDisplayedExonerations = students.slice((currentPageExonerations - 1) * itemsPerPage, currentPageExonerations * itemsPerPage);

  const paymentsDuJour = payments.filter(p => p.created_at && p.created_at.startsWith(caisseDate) && !p.is_cancelled);
  const totalCaisseJour = paymentsDuJour.reduce((sum, p) => sum + parseInt(p.amount || p.montant || 0, 10), 0);

  const filteredStudents = students.filter((s) => {
    const search = searchTermStudent.toLowerCase();
    return (s.nom?.toLowerCase() || "").includes(search) || 
           (s.prenom?.toLowerCase() || "").includes(search) || 
           (s.matricule?.toLowerCase() || "").includes(search);
  });
  const OfficialHeader = () => (
    <div style={{ borderBottom: "2px solid #b45309", paddingBottom: "10px", marginBottom: "14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div style={{ flex: "1 1 40%" }}>
          <h1 style={{ margin: 0, fontSize: "13px", fontWeight: "900", color: "#b45309", textTransform: "uppercase", letterSpacing: "0.5px" }}>
            {SCHOOL_CONFIG.name}
          </h1>
          <div style={{ fontSize: "8px", fontWeight: "700", color: "#1e293b", marginTop: "3px", lineHeight: "1.2" }}>
            {SCHOOL_CONFIG.subTitle}
          </div>
          <div style={{ fontSize: "9px", fontWeight: "800", color: "#2563eb", marginTop: "3px", fontStyle: "italic" }}>
            {SCHOOL_CONFIG.motto}
          </div>
        </div>
        <div style={{ flex: "0 0 55px", textAlign: "center" }}>
          <img src={SCHOOL_CONFIG.logoUrl} alt="Logo" style={{ width: "50px", height: "50px", objectFit: "contain" }} />
        </div>
        <div style={{ flex: "1 1 40%", textAlign: "right", fontSize: "8.5px", color: "#334155", lineHeight: "1.4" }}>
          <div><strong>Adresse :</strong> {SCHOOL_CONFIG.address}</div>
          <div><strong>Tél :</strong> {SCHOOL_CONFIG.phone}</div>
          <div><strong>E-mail :</strong> {SCHOOL_CONFIG.email}</div>
        </div>
      </div>
    </div>
  );

  return (
        <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
           <style>{`
        @media print {
                  /* ✅ Création d'une page spéciale Paysage pour les tableaux */
          @page landscapePage {
            size: A4 landscape;
            margin: 10mm;
          }

          .landscape-table {
            page: landscapePage;
          }
                  .no-print { display: none !important; }
          .print-only { display: block !important; }
          @page {
            size: A5 portrait;
            margin: 3mm;
          }
          body * {
            visibility: hidden;
          }
          #receipt-a5, #receipt-a5 *, #caisse-print, #caisse-print *, #impayes-print, #impayes-print * {
            visibility: visible;
          }
          #receipt-a5 {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            max-width: 100% !important;
            max-height: 100vh !important;  /* ✅ NOUVEAU : Force à ne pas dépasser une page */
            box-sizing: border-box !important;
            margin: 0 auto !important;
            padding: 0 !important;
            background: white !important;
            transform: none !important;
            font-size: 11px !important;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            page-break-inside: avoid !important;
            page-break-after: avoid !important;
            page-break-before: avoid !important;
            overflow: hidden !important;   /* ✅ NOUVEAU : Cache tout débordement */
          }
          #receipt-a5 table, #receipt-a5 tr {
            page-break-inside: avoid !important;
          }
          #caisse-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            margin: 0;
            padding: 0;
            background: white !important;
            transform: none !important;
          }
          #impayes-print {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            margin: 0;
            padding: 0;
            background: white !important;
            transform: none !important;
          }
          .no-print {
            display: none !important;
          }
          html, body {
            height: auto !important;
            overflow: hidden !important;
            margin: 0 !important;
            padding: 0 !important;
          }
        }
      `}</style>
      <Sidebar />

      <div style={{ flex: 1 }}>
        <Header title="Comptabilité & Gestion Financière" />

        <div style={{ padding: "30px" }}>

          {errorMessage && (
            <div style={{ background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca", padding: "12px 16px", borderRadius: "8px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <AlertCircle size={18} />
                <span style={{ fontSize: "14px", fontWeight: "600" }}>{errorMessage}</span>
              </div>
              <button onClick={() => setErrorMessage(null)} style={{ background: "none", border: "none", color: "#991b1b", cursor: "pointer" }}><XCircle size={18} /></button>
            </div>
          )}
          
          <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px", flexWrap: "wrap", gap: "10px", borderBottom: "1px solid #e2e8f0", paddingBottom: "12px" }}>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                onClick={() => setActiveTab("historique")}
                style={{
                  padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                  background: activeTab === "historique" ? "#2563eb" : "white",
                  color: activeTab === "historique" ? "white" : "#64748b"
                }}
              >
                📋 Historique & Versements
              </button>
              <button
                onClick={() => setActiveTab("dashboard")}
                style={{
                  display: "flex", alignItems: "center", gap: "6px",
                  padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                  background: activeTab === "dashboard" ? "#2563eb" : "white",
                  color: activeTab === "dashboard" ? "white" : "#64748b"
                }}
              >
                <BarChart3 size={16} /> Tableau de Bord
              </button>
              <button
                onClick={() => setActiveTab("impayes")}
                style={{
                  display: "flex", alignItems: "center", gap: "6px",
                  padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                  background: activeTab === "impayes" ? "#2563eb" : "white",
                  color: activeTab === "impayes" ? "white" : "#64748b"
                }}
              >
                             <AlertCircle size={16} /> Impayés ({studentsStatusMap.filter(s => s.reste > 0).length})
              </button>
              <button
                onClick={() => setActiveTab("exonerations")}
                style={{
                  display: "flex", alignItems: "center", gap: "6px",
                  padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                  background: activeTab === "exonerations" ? "#2563eb" : "white",
                  color: activeTab === "exonerations" ? "white" : "#64748b"
                }}
              >
                <ShieldCheck size={16} /> Bourses & Exonérations
              </button>
              <button
                onClick={() => setActiveTab("caisse")}
                style={{
                  display: "flex", alignItems: "center", gap: "6px",
                  padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                  background: activeTab === "caisse" ? "#2563eb" : "white",
                  color: activeTab === "caisse" ? "white" : "#64748b"
                }}
              >
                <DollarSign size={16} /> Clôture de Caisse
              </button>

              {currentUser.role === "admin" && (
                <button
                  onClick={() => setActiveTab("audit")}
                  style={{
                    display: "flex", alignItems: "center", gap: "6px",
                    padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer",
                    background: activeTab === "audit" ? "#7c3aed" : "white",
                    color: activeTab === "audit" ? "white" : "#7c3aed"
                  }}
                >
                  <ClipboardList size={16} /> Journal d'Audit
                </button>
              )}
            </div>

            <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
              <div style={{ background: "#eff6ff", padding: "6px 12px", borderRadius: "8px", border: "1px solid #bfdbfe", fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                <strong style={{ color: "#1e40af" }}>Année Scolaire :</strong>
                <select value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} style={{ background: "transparent", border: "none", fontWeight: "700", cursor: "pointer", color: "#1e40af" }}>
                  <option value="2026-2027">2026 - 2027 (Nouvelle Année)</option>
                  <option value="2025-2026">2025 - 2026</option>
                </select>
              </div>

              <div style={{ background: "#eff6ff", padding: "6px 12px", borderRadius: "8px", border: "1px solid #bfdbfe", display: "flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
                <span style={{ fontWeight: "700", color: "#1e40af" }}>Connecté :</span>
                <span style={{ color: "#334155", fontWeight: "600" }}>{currentUser.nom} ({currentUser.role})</span>
              </div>
            </div>
          </div>

          {activeTab === "historique" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
                <h2>Historique des Encaissements</h2>

                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  <button onClick={exportToCSV} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#16a34a", color: "white", padding: "10px 14px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <FileSpreadsheet size={16} /> Exporter Excel
                  </button>

                  <button
                    onClick={() => {
                      setSelectedStudentId("");
                      setSearchTermStudent("");
                      setPayInscription(true);
                      setPayPaperRame(false);
                      setPayDortoir(false);
                      setIsModalOpen(true);
                    }}
                    style={{ display: "flex", alignItems: "center", gap: "8px", background: "#2563eb", color: "white", padding: "10px 18px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}
                  >
                    <Plus size={18} /> Nouveau Versement
                  </button>
                </div>
              </div>

              <div style={{ background: "white", padding: "16px", borderRadius: "12px", border: "1px solid #e2e8f0", marginBottom: "16px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", flex: 1 }}>
                  <div style={{ position: "relative", minWidth: "220px" }}>
                    <Search size={18} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                    <input
                      type="text"
                      placeholder="Rechercher élève ou reçu..."
                      value={searchTermHistory}
                      onChange={(e) => { setSearchTermHistory(e.target.value); setCurrentPageHistory(1); }}
                      style={{ width: "100%", padding: "8px 10px 8px 36px", borderRadius: "8px", border: "1px solid #cbd5e1", outline: "none", fontSize: "13px" }}
                    />
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Filter size={16} style={{ color: "#64748b" }} />
                    <select
                      value={filterClassHistory}
                      onChange={(e) => { setFilterClassHistory(e.target.value); setCurrentPageHistory(1); }}
                      style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", background: "white" }}
                    >
                      {classesList.map(c => <option key={c} value={c}>Classe : {c}</option>)}
                    </select>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Calendar size={16} style={{ color: "#64748b" }} />
                    <select
                      value={filterPeriodHistory}
                      onChange={(e) => { setFilterPeriodHistory(e.target.value); setCurrentPageHistory(1); }}
                      style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", background: "white" }}
                    >
                      <option value="tous">Période : Tout l'historique</option>
                      <option value="aujourdhui">Aujourd'hui uniquement</option>
                      <option value="mois">Mois en cours</option>
                      <option value="annee">Année en cours</option>
                    </select>
                  </div>
                </div>

                <div style={{ background: "#f1f5f9", padding: "6px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px", color: "#334155" }}>
                  <span>Résultats : <strong>{filteredPayments.length}</strong> | Total Encaissé : <strong style={{ color: "#16a34a" }}>{totalFilteredAmount.toLocaleString()} CFA</strong></span>
                </div>
              </div>

              <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#2563eb", color: "white", textAlign: "left", fontSize: "14px" }}>
                      <th style={{ padding: "14px 20px" }}>N° Trans.</th>
                      <th style={{ padding: "14px 20px" }}>Date</th>
                      <th style={{ padding: "14px 20px" }}>Matricule</th>
                      <th style={{ padding: "14px 20px" }}>Nom & Prénom</th>
                      <th style={{ padding: "14px 20px" }}>Classe</th>
                      <th style={{ padding: "14px 20px" }}>Mode</th>
                      <th style={{ padding: "14px 20px" }}>Montant Versé</th>
                      <th style={{ padding: "14px 20px", textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan="8" style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Chargement des données...</td></tr>
                    ) : currentDisplayedPayments.length === 0 ? (
                      <tr><td colSpan="8" style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Aucun versement trouvé.</td></tr>
                    ) : (
                      currentDisplayedPayments.map((p) => {
                        const val = parseInt(p.amount || p.montant || 0, 10);
                        const { nomFormatted, prenomFormatted } = formatNomPrenom(p.students?.nom, p.students?.prenom);
                        return (
                          <tr key={p.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "14px", opacity: p.is_cancelled ? 0.6 : 1, background: p.is_cancelled ? "#fef2f2" : "white" }}>
                            <td style={{ padding: "14px 20px", fontWeight: "600" }}>
                              #{p.id}
                              {p.is_cancelled && <span style={{ marginLeft: "6px", color: "#dc2626", fontSize: "11px", fontWeight: "800" }}>(ANNULÉ)</span>}
                            </td>
                            <td style={{ padding: "14px 20px", color: "#64748b" }}>{p.created_at ? new Date(p.created_at).toLocaleDateString("en-GB") : "-"}</td>
                            <td style={{ padding: "14px 20px", fontWeight: "600", color: "#2563eb" }}>{p.students?.matricule || "-"}</td>
                            <td style={{ padding: "14px 20px", fontWeight: "600", color: "#1e293b" }}>{nomFormatted} {prenomFormatted}</td>
                            <td style={{ padding: "14px 20px" }}>{p.students?.classe || "-"}</td>
                            <td style={{ padding: "14px 20px" }}>
                              <span style={{ padding: "4px 8px", borderRadius: "4px", fontSize: "12px", background: "#f1f5f9", color: "#334155", fontWeight: "600" }}>{p.mode || "Espèces"}</span>
                            </td>
                            <td style={{ padding: "14px 20px", color: p.is_cancelled ? "#991b1b" : "#16a34a", fontWeight: "700", textDecoration: p.is_cancelled ? "line-through" : "none" }}>
                              {val.toLocaleString()} CFA
                            </td>
                            <td style={{ padding: "14px 20px", textAlign: "right" }}>
                              <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                                {!p.is_cancelled && (
                                  <>
                                    <button onClick={() => { setSelectedStudentId(p.student_id); setPayInscription(true); setPayPaperRame(false); setPayDortoir(false); setIsModalOpen(true); }} style={{ background: "#f0fdf4", color: "#16a34a", border: "1px solid #bbf7d0", padding: "6px 10px", borderRadius: "6px", fontWeight: "600", cursor: "pointer", fontSize: "12px" }}>
                                      <Plus size={14} /> Compléter
                                    </button>
                                    <button onClick={() => openReceipt(p)} style={{ background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe", padding: "6px 10px", borderRadius: "6px", fontWeight: "600", cursor: "pointer", fontSize: "12px" }}>
                                      <Printer size={14} /> Reçu
                                    </button>
                                  </>
                                )}
                                {currentUser.role === "admin" && !p.is_cancelled && (
                                  <button onClick={() => { setPaymentToCancel(p); setCancelModalOpen(true); }} title="Annuler le reçu (Stornage)" style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", padding: "6px 10px", borderRadius: "6px", fontWeight: "600", cursor: "pointer", fontSize: "12px" }}>
                                    <Ban size={14} /> Annuler
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>

                {totalPagesHistory > 1 && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px", background: "#f8fafc", borderTop: "1px solid #e2e8f0" }}>
                    <div style={{ fontSize: "13px", color: "#64748b" }}>Page <strong>{currentPageHistory}</strong> sur <strong>{totalPagesHistory}</strong></div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button onClick={() => setCurrentPageHistory(prev => Math.max(prev - 1, 1))} disabled={currentPageHistory === 1} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: currentPageHistory === 1 ? "not-allowed" : "pointer" }}>
                        <ChevronLeft size={16} /> Précédent
                      </button>
                      <button onClick={() => setCurrentPageHistory(prev => Math.min(prev + 1, totalPagesHistory))} disabled={currentPageHistory === totalPagesHistory} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: currentPageHistory === totalPagesHistory ? "not-allowed" : "pointer" }}>
                        Suivant <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "dashboard" && (
            <div>
              <h2 style={{ marginBottom: "20px" }}>Tableau de Bord Financier [{academicYear}]</h2>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "20px", marginBottom: "30px" }}>
                <div style={{ background: "white", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "13px", color: "#64748b", fontWeight: "600", marginBottom: "8px" }}>TOTAL ENCAISSÉ GLOBAL (VALIDE)</div>
                  <div style={{ fontSize: "28px", fontWeight: "800", color: "#16a34a" }}>{totalEncaisseGlobal.toLocaleString()} CFA</div>
                </div>

                <div style={{ background: "white", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "13px", color: "#64748b", fontWeight: "600", marginBottom: "8px" }}>TOTAL IMPAYÉS RESTANTS</div>
                  <div style={{ fontSize: "28px", fontWeight: "800", color: "#dc2626" }}>{totalImpayesGlobal.toLocaleString()} CFA</div>
                </div>

                <div style={{ background: "white", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "13px", color: "#64748b", fontWeight: "600", marginBottom: "8px" }}>TOTAL ÉLÈVES INSCRITS</div>
                  <div style={{ fontSize: "28px", fontWeight: "800", color: "#2563eb" }}>{students.length}</div>
                </div>

                <div style={{ background: "white", padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "13px", color: "#64748b", fontWeight: "600", marginBottom: "8px" }}>ÉLÈVES AYANT SOLDÉ</div>
                  <div style={{ fontSize: "28px", fontWeight: "800", color: "#0284c7" }}>
                    {studentsStatusMap.filter(s => s.reste === 0 && s.totalPaye > 0).length}
                  </div>
                </div>
              </div>

              <div style={{ background: "white", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
                <h3 style={{ marginBottom: "16px", fontSize: "16px", color: "#1e293b" }}>Évolution des encaissements par mode de règlement</h3>
                <div style={{ width: "100%", height: "260px" }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip formatter={(value) => `${value.toLocaleString()} CFA`} />
                      <Bar dataKey="montant" fill="#2563eb" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div style={{ background: "white", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                <h3 style={{ marginBottom: "16px", fontSize: "16px" }}>Détails par Mode de Règlement</h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "15px" }}>
                  {Object.entries(statsParMode).map(([mode, montant]) => (
                    <div key={mode} style={{ background: "#f8fafc", padding: "16px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                      <div style={{ fontSize: "12px", fontWeight: "700", color: "#475569", textTransform: "uppercase", marginBottom: "6px" }}>{mode}</div>
                      <div style={{ fontSize: "18px", fontWeight: "800", color: "#0f172a" }}>{montant.toLocaleString()} CFA</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

                       {activeTab === "impayes" && (
            <div id="impayes-print" style={{ background: "white", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <OfficialHeader />

              {/* EN-TÊTE ET FILTRES */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "18px", color: "#1e293b" }}>
                    {viewMode === "registre" ? "Registre Global des Versements" : viewMode === "tenues" ? "Liste des Tenues" : viewMode === "dortoir" ? "Liste du Dortoir" : "Liste des Frais de Dossier"}
                  </h2>
                  <div style={{ fontSize: "13px", color: "#2563eb", fontWeight: "700", marginTop: "4px" }}>
                    Classe : {filterClassImpayes === "Tous" ? "Toutes les classes" : filterClassImpayes}
                  </div>
                </div>

                <div className="no-print" style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                  <select value={viewMode} onChange={(e) => { setViewMode(e.target.value); setCurrentPageImpayes(1); }} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #2563eb", background: "#eff6ff", color: "#1e40af", fontWeight: "bold" }}>
                    <option value="registre">📖 Registre Global (Scolarité)</option>
                    <option value="tenues">👕 Tenues Scolaires</option>
                    <option value="dortoir">🛏️ Dortoir / Internat</option>
                    <option value="dossier">📁 Frais de Dossier</option>
                  </select>

                  <select value={filterClassImpayes} onChange={(e) => { setFilterClassImpayes(e.target.value); setCurrentPageImpayes(1); }} style={{ padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
                    {classesList.map(c => <option key={c} value={c}>Classe : {c}</option>)}
                  </select>
                  
                  <div style={{ position: "relative" }}>
                    <Search size={18} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                    <input type="text" placeholder="Rechercher..." value={searchTermImpayes} onChange={(e) => { setSearchTermImpayes(e.target.value); setCurrentPageImpayes(1); }} style={{ padding: "10px 10px 10px 36px", borderRadius: "8px", border: "1px solid #cbd5e1", width: "200px" }} />
                  </div>

                  <button onClick={() => window.print()} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#475569", color: "white", padding: "10px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <Printer size={16} /> Imprimer
                  </button>
                </div>
              </div>

              {/* TABLEAU À L'ÉCRAN */}
              <div className="no-print" style={{ borderRadius: "8px", overflowX: "auto", border: "1px solid #e2e8f0" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "1100px" }}>
                  {viewMode === "registre" && (
                    <>
                      <thead>
                        <tr style={{ background: "#1e293b", color: "white", textAlign: "left", fontSize: "12px" }}>
                          <th style={{ padding: "12px 8px" }}>N°</th>
                          <th style={{ padding: "12px 8px" }}>Noms Prénoms</th>
                          <th style={{ padding: "12px 8px" }}>Classe</th>
                          <th style={{ padding: "12px 8px", textAlign: "center" }}>1er versement</th>
                          <th style={{ padding: "12px 8px", textAlign: "center" }}>2ème v.</th>
                          <th style={{ padding: "12px 8px", textAlign: "center" }}>3ème v.</th>
                          <th style={{ padding: "12px 8px", textAlign: "center" }}>Rame</th>
                          <th style={{ padding: "12px 8px", textAlign: "center" }}>Inscription</th>
                          <th style={{ padding: "12px 8px", textAlign: "right" }}>Somme versée</th>
                          <th style={{ padding: "12px 8px", textAlign: "right" }}>Scolarité</th>
                          <th style={{ padding: "12px 8px", textAlign: "right" }}>Reste</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentDisplayedImpayes.map((st, index) => (
                                              <tr key={st.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "12px" }}>
                      <td style={{ padding: "10px 8px" }}>{(currentPageImpayes - 1) * itemsPerPage + index + 1}</td>
                      <td style={{ padding: "10px 8px", fontWeight: "600", textTransform: "uppercase" }}>{st.nom} {st.prenom}</td>
                      <td style={{ padding: "10px 8px" }}>{st.classe}</td>
                      
                      {/* Colonne 1er v. */}
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{st.payeT1 > 0 ? st.payeT1.toLocaleString() : "-"}</td>
                      
                      {/* Colonne 2ème v. */}
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{st.payeT2 > 0 ? st.payeT2.toLocaleString() : "-"}</td>
                      
                      {/* Colonne 3ème v. */}
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{st.payeT3 > 0 ? st.payeT3.toLocaleString() : "-"}</td>
                      
                      {/* Colonne Rame */}
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{st.hasRame ? "3 500" : st.rameApportee ? "Apportée" : "-"}</td>
                      
                      {/* Colonne Droit */}
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{st.hasInscription ? "5 000" : "-"}</td>
                      
                      {/* Colonne Somme versée (Calcul total) */}
                                                    {/* Colonne Somme versée (Calcul total) */}
                              <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: "bold", color: "#2563eb" }}>
                                {sommeRegistre(st).toLocaleString()}
                              </td>
                      
                      {/* Colonne Scolarité */}
                      <td style={{ padding: "10px 8px", textAlign: "right", color: "#64748b" }}>{st.totalExigibleSt.toLocaleString()}</td>
                      
                      {/* Colonne Reste */}
                      <td style={{ padding: "10px 8px", textAlign: "right", fontWeight: "bold", color: st.reste > 0 ? "#dc2626" : "#16a34a" }}>{st.reste.toLocaleString()}</td>
                    </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ background: "#f8fafc", fontWeight: "bold", fontSize: "12px", color: "#0f172a" }}>
                          <td colSpan="3" style={{ padding: "12px 8px", textAlign: "right" }}>TOTAUX (toutes les pages) :</td>
                          {totauxRegistre(listeAffichee).map((total, i) => (
                            <td key={i} style={{ padding: "12px 8px", textAlign: i < 5 ? "center" : "right" }}>{total.toLocaleString()} F</td>
                          ))}
                        </tr>
                      </tfoot>
                    </>
                  )}

                  {viewMode !== "registre" && (
                    <>
                      <thead>
                        <tr style={{ background: "#1e293b", color: "white", fontSize: "13px" }}>
                          <th style={{ padding: "12px" }}>N°</th>
                          <th style={{ padding: "12px" }}>Noms Prénoms</th>
                          <th style={{ padding: "12px" }}>Classe</th>
                          <th style={{ padding: "12px", textAlign: "center" }}>{viewMode === "tenues" ? "Statut" : "Montant payé"}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentDisplayedImpayes.map((st, index) => (
                          <tr key={st.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "10px" }}>{(currentPageImpayes - 1) * itemsPerPage + index + 1}</td>
                            <td style={{ padding: "10px", fontWeight: "bold" }}>{st.nom} {st.prenom}</td>
                            <td style={{ padding: "10px" }}>{st.classe}</td>
                            <td style={{ padding: "10px", textAlign: "center", fontWeight: "bold", color: (st.hasDortoir || st.hasDossier || st.montantTenues > 0) ? "#16a34a" : "#dc2626" }}>
                              {viewMode === "tenues" && (st.montantTenues > 0 ? `Payé : ${st.montantTenues.toLocaleString()} F` : "Non payé")}
                              {viewMode === "dortoir" && `${st.montantDortoir.toLocaleString()} F`}
                              {viewMode === "dossier" && `${st.montantDossier.toLocaleString()} F`}
                            </td>
                          </tr>
                        ))}
                        {viewMode !== "tenues" && listeAffichee.length === 0 && (
                          <tr>
                            <td colSpan="4" style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Aucun paiement trouvé.</td>
                          </tr>
                        )}
                      </tbody>
                      {viewMode !== "tenues" && (
                        <tfoot>
                          <tr style={{ background: "#f8fafc", fontWeight: "bold" }}>
                            <td colSpan="3" style={{ padding: "12px", textAlign: "right" }}>TOTAL ({listeAffichee.length} élève(s)) :</td>
                            <td style={{ padding: "12px", textAlign: "center", color: "#16a34a" }}>{totalAnnexe.toLocaleString()} F</td>
                          </tr>
                        </tfoot>
                      )}
                    </>
                  )}
                </table>
              </div>

              {/* PAGINATION */}
              {totalPagesImpayes > 1 && (
                <div className="no-print" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px", background: "#f8fafc", borderTop: "1px solid #e2e8f0" }}>
                  <div style={{ fontSize: "13px", color: "#64748b" }}>Page <strong>{currentPageImpayes}</strong> sur <strong>{totalPagesImpayes}</strong></div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button onClick={() => setCurrentPageImpayes(prev => Math.max(prev - 1, 1))} disabled={currentPageImpayes === 1} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}><ChevronLeft size={16} /> Précédent</button>
                    <button onClick={() => setCurrentPageImpayes(prev => Math.min(prev + 1, totalPagesImpayes))} disabled={currentPageImpayes === totalPagesImpayes} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>Suivant <ChevronRight size={16} /></button>
                  </div>
                </div>
              )}

              {/* TABLEAU D'IMPRESSION (SÉPARÉ PAR CLASSE) */}
              <div className="print-only" style={{ display: "none" }}>
                <div style={{ padding: "0" }}>
                  {viewMode === "registre" ? (
                    Object.entries(
                      filteredImpayes.reduce((acc, st) => {
                        const cls = st.classe || "Sans classe";
                        if (!acc[cls]) acc[cls] = [];
                        acc[cls].push(st);
                        return acc;
                      }, {})
                    ).map(([cls, students], index) => (
                      <div key={cls} style={{ pageBreakBefore: index > 0 ? 'always' : 'auto', marginBottom: '20px' }}>
                        
                        <h3 style={{ textAlign: "center", fontSize: "14px", fontWeight: "bold", marginBottom: "10px", textTransform: "uppercase" }}>
                          REGISTRE GLOBAL DES VERSEMENTS - CLASSE : {cls}
                        </h3>

                        <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "8px", tableLayout: "fixed" }}>
                                                 <thead>
                        <tr style={{ background: "#f1f5f9" }}>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "4%", textAlign: "center" }}>N°</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "18%", textAlign: "left" }}>Noms Prénoms</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "10%", textAlign: "left" }}>Classe</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "10%", textAlign: "center" }}>1er versement</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "8%", textAlign: "center" }}>2ème v.</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "8%", textAlign: "center" }}>3ème v.</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "6%", textAlign: "center" }}>Rame</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "6%", textAlign: "center" }}>Inscription</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "10%", textAlign: "right" }}>Somme versée</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "10%", textAlign: "right" }}>Scolarité</th>
                          <th style={{ border: "1px solid #000", padding: "4px", width: "10%", textAlign: "right" }}>Reste</th>
                        </tr>
                      </thead>
                          <tbody>
                            {students.map((st, idx) => (
                                                                                  <tr key={st.id} style={{ borderBottom: "1px solid #000" }}>
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{idx + 1}</td>
                              <td style={{ border: "1px solid #000", padding: "4px", fontWeight: "bold", wordBreak: "break-word" }}>{st.nom} {st.prenom}</td>
                              <td style={{ border: "1px solid #000", padding: "4px", wordBreak: "break-word" }}>{st.classe}</td>
                              
                              {/* 1er versement */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{st.payeT1 > 0 ? st.payeT1.toLocaleString() : "-"}</td>
                              
                              {/* 2ème versement */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{st.payeT2 > 0 ? st.payeT2.toLocaleString() : "-"}</td>
                              
                              {/* 3ème versement */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{st.payeT3 > 0 ? st.payeT3.toLocaleString() : "-"}</td>
                              
                              {/* Rame */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{st.hasRame ? "3 500" : st.rameApportee ? "Apportée" : "-"}</td>
                              
                              {/* Droit */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "center" }}>{st.hasInscription ? "5 000" : "-"}</td>
                              
                              {/* Somme versée (le fameux calcul) */}
                                                            {/* Somme versée */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "right", fontWeight: "bold" }}>
                                {sommeRegistre(st).toLocaleString()}
                              </td>
                              
                              {/* Scolarité */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "right" }}>{st.totalExigibleSt.toLocaleString()}</td>
                              
                              {/* Reste */}
                              <td style={{ border: "1px solid #000", padding: "4px", textAlign: "right", fontWeight: "bold" }}>{st.reste.toLocaleString()}</td>
                            </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr style={{ background: "#f1f5f9", fontWeight: "bold" }}>
                              <td colSpan="3" style={{ border: "1px solid #000", padding: "4px", textAlign: "right" }}>TOTAUX CLASSE :</td>
                              {totauxRegistre(students).map((total, i) => (
                                <td key={i} style={{ border: "1px solid #000", padding: "4px", textAlign: i < 5 ? "center" : "right" }}>{total.toLocaleString()}</td>
                              ))}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ))
                  ) : (
                   <div style={{ overflowX: "auto", marginTop: "10px" }}>
  <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #000", fontSize: "12px", tableLayout: "fixed" }}>
    <thead>
      <tr style={{ background: "#f1f5f9" }}>
        <th style={{ border: "1px solid #000", padding: "8px", width: "10%" }}>N°</th>
        <th style={{ border: "1px solid #000", padding: "8px", width: "40%" }}>Noms Prénoms</th>
        <th style={{ border: "1px solid #000", padding: "8px", width: "20%" }}>Classe</th>
        <th style={{ border: "1px solid #000", padding: "8px", width: "30%" }}>{viewMode === "tenues" ? "Statut" : "Montant payé"}</th>
      </tr>
    </thead>
    <tbody>
      {listeAffichee
        .map((st, index) => (
      <tr key={st.id} style={{ borderBottom: "1px solid #000" }}>
  <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>{index + 1}</td>
  <td style={{ border: "1px solid #000", padding: "8px", fontWeight: "bold" }}>{st.nom} {st.prenom}</td>
  <td style={{ border: "1px solid #000", padding: "8px" }}>{st.classe}</td>
  <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>
    {viewMode === "tenues" && (
      st.montantTenues > 0 ? `Payé : ${st.montantTenues.toLocaleString()} F` : "Non payé"
    )}
    {viewMode === "dortoir" && `${st.montantDortoir.toLocaleString()} F`}
    {viewMode === "dossier" && `${st.montantDossier.toLocaleString()} F`}
  </td>
</tr>
        ))}
        {viewMode !== "tenues" && (
          <tr style={{ fontWeight: "bold" }}>
            <td colSpan="3" style={{ border: "1px solid #000", padding: "8px", textAlign: "right" }}>TOTAL ({listeAffichee.length} élève(s)) :</td>
            <td style={{ border: "1px solid #000", padding: "8px", textAlign: "center" }}>{totalAnnexe.toLocaleString()} F</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
)}
    </div>
              </div>
            </div>
  )}

  {activeTab === "exonerations" && (
    <div>
              <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#2563eb", color: "white", textAlign: "left", fontSize: "14px" }}>
                      <th style={{ padding: "14px 20px" }}>Matricule</th>
                      <th style={{ padding: "14px 20px" }}>Nom & Prénom</th>
                      <th style={{ padding: "14px 20px" }}>Classe</th>
                      <th style={{ padding: "14px 20px" }}>Scolarité Standard</th>
                      <th style={{ padding: "14px 20px" }}>Remise / Bourse (CFA)</th>
                      <th style={{ padding: "14px 20px" }}>Nouveau Total Exigible</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentDisplayedExonerations.map((st) => {
                      const details = getFeeDetails(st);
                      const currentRemise = customReductions[st.id] || 0;
                      const { nomFormatted, prenomFormatted } = formatNomPrenom(st.nom, st.prenom);
                      return (
                        <tr key={st.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "14px" }}>
                          <td style={{ padding: "14px 20px", fontWeight: "600", color: "#2563eb" }}>{st.matricule || "-"}</td>
                          <td style={{ padding: "14px 20px", fontWeight: "600", color: "#1e293b" }}>{nomFormatted} {prenomFormatted}</td>
                          <td style={{ padding: "14px 20px" }}>{st.classe || "-"}</td>
                          <td style={{ padding: "14px 20px" }}>{details.baseTotal.toLocaleString()} CFA</td>
                          <td style={{ padding: "14px 20px" }}>
                            <input
                              type="number"
                              placeholder="Ex : 25000"
                              disabled={currentUser.role !== "admin"}
                              value={currentRemise === 0 ? "" : currentRemise}
                              onChange={async (e) => {
                                if (currentUser.role !== "admin") return;
                                const val = parseInt(e.target.value, 10) || 0;
                                setCustomReductions(prev => ({ ...prev, [st.id]: val }));
                                await recordAuditLog("MODIFICATION_REMISE", `Mise à jour bourse/remise à ${val} CFA pour l'élève ID ${st.id}`);
                              }}
                              style={{ padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", width: "140px" }}
                            />
                          </td>
                          <td style={{ padding: "14px 20px", fontWeight: "800", color: "#16a34a" }}>
                            {details.total.toLocaleString()} CFA
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {totalPagesExonerations > 1 && (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 20px", background: "#f8fafc", borderTop: "1px solid #e2e8f0" }}>
                    <div style={{ fontSize: "13px", color: "#64748b" }}>Page <strong>{currentPageExonerations}</strong> sur <strong>{totalPagesExonerations}</strong></div>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button onClick={() => setCurrentPageExonerations(prev => Math.max(prev - 1, 1))} disabled={currentPageExonerations === 1} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>
                        <ChevronLeft size={16} /> Précédent
                      </button>
                      <button onClick={() => setCurrentPageExonerations(prev => Math.min(prev + 1, totalPagesExonerations))} disabled={currentPageExonerations === totalPagesExonerations} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>
                        Suivant <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "caisse" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
                <h2>Clôture de Caisse Journalière</h2>

                <div className="no-print" style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                  <label style={{ fontSize: "13px", fontWeight: "600" }}>Date de caisse :</label>
                  <input type="date" value={caisseDate} onChange={(e) => setCaisseDate(e.target.value)} style={{ padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
                  <button onClick={() => window.print()} style={{ display: "flex", alignItems: "center", gap: "6px", background: "#2563eb", color: "white", padding: "9px 16px", borderRadius: "8px", border: "none", fontWeight: "600", cursor: "pointer" }}>
                    <Printer size={16} /> Imprimer Point de Caisse
                  </button>
                </div>
              </div>

              <div id="caisse-print" style={{ background: "white", padding: "24px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                <OfficialHeader />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                  <h3 style={{ margin: 0, fontSize: "16px", color: "#2563eb", textTransform: "uppercase" }}>RAPPORT DE CLÔTURE DE CAISSE JOURNALIER</h3>
                  <div style={{ textAlign: "right", fontSize: "13px" }}>
                    <div><strong>Date :</strong> {new Date(caisseDate).toLocaleDateString("en-GB")}</div>
                    <div><strong>Transactions Valides :</strong> {paymentsDuJour.length}</div>
                  </div>
                </div>

                <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "8px", marginBottom: "20px", display: "flex", justifyContent: "space-between", alignItems: "center", border: "1px solid #cbd5e1" }}>
                  <span style={{ fontSize: "15px", fontWeight: "700", color: "#334155" }}>TOTAL ENCAISSÉ CE JOUR :</span>
                  <span style={{ fontSize: "24px", fontWeight: "900", color: "#16a34a" }}>{totalCaisseJour.toLocaleString()} CFA</span>
                </div>

                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#f1f5f9", textAlign: "left", fontSize: "13px", color: "#334155" }}>
                      <th style={{ padding: "10px 14px" }}>N° Trans.</th>
                      <th style={{ padding: "10px 14px" }}>Heure</th>
                      <th style={{ padding: "10px 14px" }}>Matricule</th>
                      <th style={{ padding: "10px 14px" }}>Nom & Prénom</th>
                      <th style={{ padding: "10px 14px" }}>Mode</th>
                      <th style={{ padding: "10px 14px" }}>Caissier / Agent</th>
                      <th style={{ padding: "10px 14px", textAlign: "right" }}>Montant</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentsDuJour.length === 0 ? (
                      <tr><td colSpan="7" style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Aucun versement enregistré à cette date.</td></tr>
                    ) : (
                      paymentsDuJour.map(p => {
                        const { nomFormatted, prenomFormatted } = formatNomPrenom(p.students?.nom, p.students?.prenom);
                        return (
                          <tr key={p.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                            <td style={{ padding: "10px 14px", fontWeight: "600" }}>#{p.id}</td>
                            <td style={{ padding: "10px 14px", color: "#64748b" }}>{p.created_at ? new Date(p.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : "-"}</td>
                            <td style={{ padding: "10px 14px", color: "#2563eb", fontWeight: "600" }}>{p.students?.matricule}</td>
                            <td style={{ padding: "10px 14px", fontWeight: "600", color: "#1e293b" }}>{nomFormatted} {prenomFormatted}</td>
                            <td style={{ padding: "10px 14px" }}>{p.mode || "Espèces"}</td>
                            <td style={{ padding: "10px 14px", fontWeight: "600", color: "#475569" }}>{getAgentNameFromNotes(p.notes)}</td>
                            <td style={{ padding: "10px 14px", textAlign: "right", color: "#16a34a", fontWeight: "700" }}>{parseInt(p.amount || p.montant || 0, 10).toLocaleString()} CFA</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

                  {activeTab === "audit" && currentUser.role === "admin" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: "18px", color: "#1e293b" }}>Journal d'Audit & Traçabilité</h2>
                  <p style={{ color: "#64748b", fontSize: "13px", marginTop: "4px" }}>
                    Historique sécurisé de toutes les opérations financières.
                  </p>
                </div>
                <button onClick={() => window.location.reload()} style={{ background: "#7c3aed", color: "white", border: "none", padding: "8px 14px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}>
                  🔄 Actualiser les logs
                </button>
              </div>

              {/* ✅ BARRE DE RECHERCHE AJOUTÉE ICI */}
              <div className="no-print" style={{ display: "flex", gap: "10px", marginBottom: "16px" }}>
                <div style={{ position: "relative", width: "350px" }}>
                  <Search size={18} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
                  <input 
                    type="text" 
                    placeholder="Rechercher un agent, une action..." 
                    value={searchTermAudit} 
                    onChange={(e) => setSearchTermAudit(e.target.value)} 
                    style={{ width: "100%", padding: "10px 10px 10px 36px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "14px" }}
                  />
                </div>
              </div>

              <div style={{ background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "#7c3aed", color: "white", textAlign: "left", fontSize: "13px" }}>
                      <th style={{ padding: "14px 20px" }}>Date & Heure</th>
                      <th style={{ padding: "14px 20px" }}>Utilisateur</th>
                      <th style={{ padding: "14px 20px" }}>Rôle</th>
                      <th style={{ padding: "14px 20px" }}>Action</th>
                      <th style={{ padding: "14px 20px" }}>Détails de l'opération</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.length === 0 ? (
                      <tr><td colSpan="5" style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>Aucun journal enregistré.</td></tr>
                    ) : (
                      /* ✅ FILTRE AJOUTÉ ICI */
                      auditLogs
                        .filter((log) => {
                          const search = searchTermAudit.toLowerCase();
                          return (
                            (log.user_name?.toLowerCase() || "").includes(search) ||
                            (log.action?.toLowerCase() || "").includes(search) ||
                            (log.details?.toLowerCase() || "").includes(search)
                          );
                        })
                        .map((log) => (
                          <tr key={log.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "13px" }}>
                            <td style={{ padding: "14px 20px", color: "#64748b" }}>{log.created_at ? new Date(log.created_at).toLocaleString("en-GB") : "-"}</td>
                            <td style={{ padding: "14px 20px", fontWeight: "700", color: "#1e293b" }}>{log.user_name || "Admin"}</td>
                            <td style={{ padding: "14px 20px" }}>
                              <span style={{ background: "#ede9fe", color: "#6d28d9", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: "700" }}>{log.role || "admin"}</span>
                            </td>
                            <td style={{ padding: "14px 20px", fontWeight: "600", color: "#2563eb" }}>{log.action}</td>
                           <td style={{ padding: "14px 20px", color: "#334155" }}>{log.details}</td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Enregistrer un versement" maxWidth="800px">
        <form
          onSubmit={handleAddPayment}
          style={{
            maxHeight: "80vh",
      overflowY: "auto",
      paddingRight: "8px",
      width: "100%"
    }}
  >
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Sélectionner l'élève *</label>
            <input
              type="text"
              placeholder="🔍 Rechercher..."
              value={searchTermStudent}
              onChange={(e) => setSearchTermStudent(e.target.value)}
              style={{ width: "100%", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", marginBottom: "8px", background: "#f8fafc" }}
            />
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              required
              style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13px" }}
            >
              <option value="">-- Choisir un élève --</option>
              {filteredStudents
                .slice()
                .sort((a, b) => {
                  if (a.created_at && b.created_at) {
                    return new Date(b.created_at) - new Date(a.created_at);
                  }
                  return b.id - a.id;
                })
                .map((s) => {
                  const affected = checkIsAffected(s);
                  const { nomFormatted, prenomFormatted } = formatNomPrenom(s.nom, s.prenom);
                  return (
                    <option key={s.id} value={s.id}>
                      🆕 {nomFormatted} {prenomFormatted} — {s.classe || "Sans classe"} [{s.matricule || "Sans mat."}] {affected ? "(Affecté État)" : ""}
                    </option>
                  );
                })}
            </select>
          </div>
{/* --- MODULE FRAIS DE DOSSIER / EXAMENS --- */}
          {selectedStudent && getExamOptionsByClass(selectedStudent.classe || selectedStudent.class_name).length > 0 && (
  <div style={{ background: "#fff7ed", padding: "14px", borderRadius: "8px", border: "1px solid #fed7aa", marginTop: "12px" }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
      <span style={{ fontWeight: "700", color: "#9a3412", fontSize: "14px" }}>
        📁 Frais de dossier / examens
      </span>
      {totalDossiers > 0 && (
        <span style={{ color: "#c2410c", fontWeight: "800", fontSize: "13px" }}>
          Total : {totalDossiers.toLocaleString()} CFA
        </span>
      )}
    </div>
    <div style={{ marginTop: "6px", fontSize: "11px", color: "#9a3412", marginBottom: "10px" }}>
      Plusieurs examens peuvent être sélectionnés.
    </div>

    {/* Liste des cases à cocher sécurisée */}
    {getExamOptionsByClass(selectedStudent.classe || selectedStudent.class_name).map((exam) => {
      if (!exam || !exam.label) return null;
      const isChecked = examSelections.some((item) =>
        typeof item === "object" ? item?.label === exam.label : item === exam.label
      );

      return (
        <label key={exam.label} style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "13px", marginBottom: "6px", cursor: "pointer", color: "#431407" }}>
          <input
            type="checkbox"
            checked={isChecked}
            onChange={(e) => {
              if (e.target.checked) {
                setExamSelections((prev) => [...prev, exam.label]);
                setAmount((prev) => (parseInt(prev || 0, 10) + exam.price).toString());
              } else {
                setExamSelections((prev) => prev.filter((item) =>
                  typeof item === "object" ? item?.label !== exam.label : item !== exam.label
                ));
                setAmount((prev) => Math.max(0, parseInt(prev || 0, 10) - exam.price).toString());
              }
            }}
          />
          <span>{exam.label} ({(exam.price || 0).toLocaleString()} CFA)</span>
        </label>
      );
    })}
  </div>
)}
          {/* --- MODULE TENUES SCOLAIRES --- */}
          <div style={{ background: "#f8fafc", padding: "14px", borderRadius: "8px", marginTop: "12px", marginBottom: "16px", border: "1px solid #e2e8f0" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: "700", color: "#1e293b", fontSize: "13px" }}>
                👕 Tenues Scolaires (À la carte)
              </span>
              {totalTenues > 0 && (
                <span style={{ color: "#2563eb", fontWeight: "800", fontSize: "13px" }}>
                  Tenues sous-totales : {totalTenues.toLocaleString()} CFA
                </span>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "8px" }}>
              {UNIFORM_PRICES.map((item) => {
                const quantity = uniformQuantities[item.id] || 0;
                const isChecked = quantity > 0;

                return (
                  <div key={item.id} style={{ background: "white", padding: "8px 10px", borderRadius: "8px", border: isChecked ? "1.5px solid #2563eb" : "1px solid #cbd5e1" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setUniformQuantities(prev => ({
                              ...prev,
                              [item.id]: checked ? 1 : 0
                            }));
                          }}
                        />
                        <span style={{ fontWeight: "600", fontSize: "12px", color: "#334155" }}>{item.label}</span>
                      </label>
                      <span style={{ fontSize: "11px", color: "#64748b", fontWeight: "700" }}>
                        {item.price.toLocaleString()} F
                      </span>
                    </div>

                    {isChecked && (
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "6px", paddingTop: "6px", borderTop: "1px dashed #e2e8f0" }}>
                        <span style={{ fontSize: "11px", color: "#475569" }}>Quantité :</span>
                        <input
                          type="number"
                          min="1"
                          value={quantity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0;
                            setUniformQuantities(prev => ({
                              ...prev,
                              [item.id]: val
                            }));
                          }}
                          style={{ width: "50px", padding: "2px 4px", fontSize: "12px", textAlign: "center", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {selectedStudent && (
            <div style={{ background: "#f8fafc", padding: "14px", borderRadius: "8px", marginBottom: "16px", border: "1px solid #e2e8f0", fontSize: "13px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", borderBottom: "1px solid #e2e8f0", paddingBottom: "6px" }}>
                <span style={{ fontWeight: "700", color: "#1e293b" }}>Échéancier ({selectedStudent.classe})</span>
                {fees.reduction > 0 && <span style={{ background: "#fef3c7", color: "#92400e", padding: "2px 6px", borderRadius: "4px", fontSize: "11px", fontWeight: "700" }}>Remise de {fees.reduction.toLocaleString()} CFA</span>}
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                <span>Total Scolarité (après remise) :</span><strong>{fees.total.toLocaleString()} CFA</strong>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                <span>Déjà versé à ce jour :</span><strong style={{ color: "#2563eb" }}>{totalDejaPaye.toLocaleString()} CFA</strong>
              </div>

              <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "6px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: alreadyPaidInscriptionHistory ? "not-allowed" : "pointer", opacity: alreadyPaidInscriptionHistory ? 0.6 : 1 }}>
                  <input 
                    type="checkbox" 
                    checked={alreadyPaidInscriptionHistory ? false : payInscription} 
                    disabled={alreadyPaidInscriptionHistory}
                    onChange={(e) => setPayInscription(e.target.checked)} 
                  />
                  <span>
                    Frais d'inscription / réinscription (+5 000 CFA) 
                    {alreadyPaidInscriptionHistory && <strong style={{ color: "#16a34a", marginLeft: "6px" }}>✓ (Déjà payé)</strong>}
                  </span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: (alreadyPaidRameHistory || rameDejaApportee) ? "not-allowed" : "pointer", opacity: (alreadyPaidRameHistory || rameDejaApportee) ? 0.6 : 1 }}>
                  <input 
                    type="checkbox" 
                    checked={(alreadyPaidRameHistory || rameDejaApportee) ? false : payPaperRame} 
                    disabled={alreadyPaidRameHistory || rameDejaApportee}
                    onChange={(e) => setPayPaperRame(e.target.checked)} 
                  />
                  <span>
                    Rame de papier (+3 500 CFA)
                    {alreadyPaidRameHistory && <strong style={{ color: "#16a34a", marginLeft: "6px" }}>✓ (Déjà payé)</strong>}
                    {rameDejaApportee && <strong style={{ color: "#16a34a", marginLeft: "6px" }}>✓ (Rame apportée)</strong>}
                  </span>
                </label>
                {!alreadyPaidRameHistory && (
                  <button
                    type="button"
                    onClick={toggleRameApportee}
                    disabled={isSavingRame || !rameDisponible}
                    style={{ alignSelf: "flex-start", padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer", fontSize: "12px", fontWeight: "600" }}
                  >
                    {rameDejaApportee ? "Retirer « Rame apportée »" : "📦 Marquer « Rame apportée » (sans paiement)"}
                  </button>
                )}
                

               <label style={{ 
  display: "flex", 
  alignItems: "center", 
  gap: "8px", 
  cursor: alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE ? "not-allowed" : "pointer", 
  background: alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE ? "#f1f5f9" : "#fef3c7", 
  padding: "6px", 
  borderRadius: "6px", 
  border: alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE ? "1px solid #cbd5e1" : "1px solid #fde68a",
  opacity: alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE ? 0.7 : 1
}}>
  <input
  type="number"
  placeholder="Montant versé pour le dortoir"
  value={payDortoir === false ? "" : payDortoir} 
  disabled={alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE}
  min="0"
  max={Math.max(0, EXTRA_FEES.DORTOIR_FEE - alreadyPaidDortoirHistory)}
  onChange={(e) => setPayDortoir(Number(e.target.value))}
  style={{ padding: "8px", borderRadius: "6px", border: "1px solid #ccc", width: "100%", marginTop: "5px" }}
/>
  <span>
    <strong>Option Dortoir / Internat (+35 000 CFA)</strong>
    {alreadyPaidDortoirHistory >= EXTRA_FEES.DORTOIR_FEE ? (
      <strong style={{ color: "#16a34a", marginLeft: "6px" }}>✓ (Déjà payé)</strong>
    ) : (
      <> — <em>Déjà payé : {alreadyPaidDortoirHistory.toLocaleString()} CFA · Reste : {(EXTRA_FEES.DORTOIR_FEE - alreadyPaidDortoirHistory).toLocaleString()} CFA (non inclus dans la scolarité)</em></>
    )}
  </span>
</label>
              </div>

              <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid #cbd5e1", display: "flex", justifyContent: "space-between", fontWeight: "800", fontSize: "14px", background: "#fef2f2", padding: "8px", borderRadius: "6px" }}>
             <span style={{ color: "#991b1b" }}>Reste à payer (scolarité, droits et rame) :</span>
<span style={{ color: totalAttendu > totalDejaPaye ? "#dc2626" : "#16a34a", fontWeight: "bold" }}>
  {Math.max(0, totalAttendu - totalDejaPaye).toLocaleString()} CFA
</span>
              </div>
            </div>
          )}
{/* Échéancier visuel des 3 tranches */}
{(() => {
  if (!selectedStudentId) return null;

  const currentStudent = (students || []).find(s => String(s.id) === String(selectedStudentId));
  if (!currentStudent) return null;

  const feeInfo = getFeeDetails(currentStudent);
  if (!feeInfo) return null;

  const totalScolariteFixe = feeInfo.baseTotal || feeInfo.total || 0;

// Récupération dynamique basée sur la grille tarifaire exacte
const matchedFees = getExactInstallments(
  currentStudent?.classe || currentStudent?.class_name,
  totalScolariteFixe
);

const resteLibre = isAffecteBepGenieCivil(currentStudent);
const v1 = resteLibre ? Math.min(BEP_GC_AFFECTE.v1, feeInfo.total) : (feeInfo.installments?.v1 || matchedFees.v1);
const v2 = resteLibre ? feeInfo.total - v1 : (feeInfo.installments?.v2 || matchedFees.v2);
const v3 = resteLibre ? 0 : (feeInfo.installments?.v3 || matchedFees.v3);
  
// Calcule uniquement ce qui a été versé pour la scolarité pure
const registrationFeePaid = currentStudent?.registration_fee_paid ? 5000 : 0;
const paperFeePaid = currentStudent?.paper_fee_paid ? 3500 : 0;
const totalAnnexesPayees = registrationFeePaid + paperFeePaid;

// Le vrai déjà payé en scolarité = Total encaissé moins les frais annexes
const totalEncaisse = typeof totalDejaPaye !== 'undefined' ? totalDejaPaye : (feeInfo.totalPaid || 0);
const dejaPaye = scolaritePurePayee;
  // Vérification du statut de chaque tranche
  const isV1Done = dejaPaye >= v1;
  const isV2Done = dejaPaye >= (v1 + v2);
  const resteLibreAPayer = Math.max(0, v1 + v2 - Math.max(dejaPaye, v1));
  const isV3Done = dejaPaye >= totalScolariteFixe;

  const handleSelectInstallment = (amount, isDone) => {
    if (isDone) return; // Empêche l'action si déjà payé

    if (typeof setAmount === 'function') {
      setAmount(amount);
    } else if (typeof setFormData === 'function') {
      setFormData(prev => ({ ...prev, amount: amount }));
    }
  };

  return (
    <div style={{ backgroundColor: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '12px', marginTop: '12px', marginBottom: '12px', fontSize: '12px' }}>
      <p style={{ fontWeight: '600', color: '#374151', marginBottom: '8px' }}>
        Échéancier de règlement ({currentStudent.classe || currentStudent.class_name || ''}) — <span style={{ fontWeight: 'normal', fontStyle: 'italic', color: '#2563eb' }}>Cliquez sur une tranche à payer</span> :
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', textAlign: 'center' }}>
        
        {/* 1er Versement */}
        <div 
          onClick={() => handleSelectInstallment(v1, isV1Done)}
          style={{ 
            padding: '8px', 
            borderRadius: '6px', 
            border: '1px solid #cbd5e1', 
            backgroundColor: isV1Done ? '#dcfce7' : '#ffffff',
            cursor: isV1Done ? 'not-allowed' : 'pointer',
            opacity: isV1Done ? 0.85 : 1,
            transition: 'all 0.2s',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}
          title={isV1Done ? "Tranche déjà réglée" : "Cliquer pour verser ce montant"}
        >
          <span style={{ display: 'block', fontWeight: 'bold' }}>1er Versement</span>
          <span style={{ display: 'block', color: '#64748b', fontSize: '10px' }}>
            {isV1Done ? '✓ Payé' : '(Inscription)'}
          </span>
          <span style={{ fontWeight: '600', color: isV1Done ? '#166534' : '#1e40af' }}>{v1.toLocaleString()} F</span>
        </div>

        {/* 2ème Versement */}
        <div 
          onClick={() => { if (!resteLibre) handleSelectInstallment(v2, isV2Done); }}
          style={{ 
            padding: '8px', 
            borderRadius: '6px', 
            border: '1px solid #cbd5e1', 
            backgroundColor: isV2Done ? '#dcfce7' : '#ffffff',
            cursor: isV2Done ? 'not-allowed' : 'pointer',
            opacity: isV2Done ? 0.85 : 1,
            transition: 'all 0.2s',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}
          title={isV2Done ? "Tranche déjà réglée" : "Cliquer pour verser ce montant"}
        >
          <span style={{ display: 'block', fontWeight: 'bold' }}>{resteLibre ? '2e et 3e Versements' : '2e Versement'}</span>
          <span style={{ display: 'block', color: '#64748b', fontSize: '10px' }}>
            {isV2Done ? '✓ Payé' : resteLibre ? '(Montants libres)' : '(Fin Nov)'}
          </span>
          <span style={{ fontWeight: '600', color: isV2Done ? '#166534' : '#1e40af' }}>{resteLibre ? `Reste : ${resteLibreAPayer.toLocaleString()} F` : `${v2.toLocaleString()} F`}</span>
        </div>

        {!resteLibre && (
        <div 
          onClick={() => handleSelectInstallment(v3, isV3Done)}
          style={{ 
            padding: '8px', 
            borderRadius: '6px', 
            border: '1px solid #cbd5e1', 
            backgroundColor: isV3Done ? '#dcfce7' : '#ffffff',
            cursor: isV3Done ? 'not-allowed' : 'pointer',
            opacity: isV3Done ? 0.85 : 1,
            transition: 'all 0.2s',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}
          title={isV3Done ? "Tranche déjà réglée" : "Cliquer pour verser ce montant"}
        >
          <span style={{ display: 'block', fontWeight: 'bold' }}>3ème Versement</span>
          <span style={{ display: 'block', color: '#64748b', fontSize: '10px' }}>
            {isV3Done ? '✓ Payé' : '(Fin Déc)'}
          </span>
          <span style={{ fontWeight: '600', color: isV3Done ? '#166534' : '#1e40af' }}>{v3.toLocaleString()} F</span>
        </div>
        )}

      </div>
    </div>
  );
})()}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Montant versé aujourd'hui (CFA Entier) *</label>
            <input
              type="number"
              step="1"
              placeholder="Ex : 50000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
            />
          </div>

          {selectedStudent && versementActuel > 0 && (
            <div style={{ background: "#f0fdf4", padding: "12px", borderRadius: "8px", marginBottom: "16px", border: "1px solid #bbf7d0" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "#166534" }}>
                <span>Nouveau Reste à Payer Scolarité après ce versement :</span>
                <strong style={{ color: resteAPayer > 0 ? "#dc2626" : "#16a34a", fontSize: "15px" }}>{resteAPayer.toLocaleString()} CFA</strong>
              </div>
            </div>
          )}

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Mode de Règlement *</label>
            <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }}>
              <option value="Espèces">Espèces</option>
              <option value="Orange Money">Orange Money</option>
              <option value="Moov Money">Moov Money</option>
              <option value="Virement Bancaire">Virement Bancaire</option>
              <option value="Chèque">Chèque</option>
            </select>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Notes / Observations</label>
            <textarea placeholder="Observations..." value={paymentNote} onChange={(e) => setPaymentNote(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", minHeight: "60px" }} />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              style={{ padding: "8px 16px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                padding: "8px 18px",
                borderRadius: "6px",
                border: "none",
                background: isSubmitting ? "#94a3b8" : "#2563eb",
                color: "white",
                fontWeight: "600",
                cursor: isSubmitting ? "not-allowed" : "pointer",
                opacity: isSubmitting ? 0.7 : 1
              }}
            >
              {isSubmitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={cancelModalOpen} onClose={() => setCancelModalOpen(false)} title="Annulation Légale de Reçu">
        {paymentToCancel && (
          <div>
            <div style={{ background: "#fef2f2", padding: "12px", borderRadius: "8px", border: "1px solid #fecaca", color: "#991b1b", fontSize: "13px", marginBottom: "16px" }}>
              <strong>Avertissement Comptable :</strong> La transaction <strong>#{paymentToCancel.id}</strong> d'un montant de <strong>{parseInt(paymentToCancel.amount || 0, 10).toLocaleString()} CFA</strong> sera marquée comme <em>ANNULÉE</em>. Elle ne sera pas supprimée de la base de données pour préserver l'historique et la conformité légale.
            </div>

            <div style={{ marginBottom: "16px" }}>
              <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Motif d'annulation obligatoire *</label>
              <textarea
                placeholder="Ex : Erreur de montant saisi par le comptable..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                required
                style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", minHeight: "80px" }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <button type="button" onClick={() => setCancelModalOpen(false)} style={{ padding: "8px 16px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>Abandonner</button>
              <button type="button" onClick={handleCancelPayment} style={{ padding: "8px 18px", borderRadius: "6px", border: "none", background: "#dc2626", color: "white", fontWeight: "600", cursor: "pointer" }}>Confirmer l'Annulation</button>
            </div>
          </div>
        )}
      </Modal>

      {selectedReceipt && (
        <Modal isOpen={receiptModalOpen} onClose={() => setReceiptModalOpen(false)} title="">
          <div id="receipt-a5" style={{ padding: "15px", color: "#0f172a", fontFamily: "sans-serif", maxWidth: "100%", margin: "0 auto", background: "white" }}>
            <OfficialHeader />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
              <div style={{ width: "100px" }}></div>
              <div style={{ textAlign: "center" }}>
                <span style={{ background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", padding: "3px 12px", borderRadius: "20px", fontSize: "10px", fontWeight: "800", textTransform: "uppercase" }}>
                  REÇU DE PAIEMENT N° {selectedReceipt.id}
                </span>
              </div>
              <div style={{ width: "100px", textAlign: "right" }}>
                {(selectedReceipt.reste_a_payer || 0) === 0 &&
                  !selectedReceipt.is_cancelled &&
                  !isIndependentAnnexPayment(selectedReceipt) && (
                  <div style={{ border: "2px solid #16a34a", color: "#16a34a", padding: "2px 6px", borderRadius: "6px", fontWeight: "900", fontSize: "10px", textTransform: "uppercase", backgroundColor: "#f0fdf4" }}>
                    SOLDÉ
                  </div>
                )}
                {selectedReceipt.is_cancelled && (
                  <div style={{ border: "2px solid #dc2626", color: "#dc2626", padding: "2px 6px", borderRadius: "6px", fontWeight: "900", fontSize: "10px", textTransform: "uppercase", backgroundColor: "#fef2f2" }}>
                    ANNULÉ
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const { nomFormatted, prenomFormatted } = formatNomPrenom(selectedReceipt.students?.nom, selectedReceipt.students?.prenom);
              const isAffectedReceipt = selectedReceipt.students?.is_affecte_etat === true;
              return (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 10px", fontSize: "10.5px", background: "#f8fafc", padding: "6px 10px", borderRadius: "6px", border: "1px solid #e2e8f0", marginBottom: "8px" }}>
                  <div><strong>Date :</strong> {selectedReceipt.created_at ? new Date(selectedReceipt.created_at).toLocaleDateString("en-GB") : "-"}</div>
                  <div><strong>Mode :</strong> {selectedReceipt.mode || "Espèces"}</div>
                  <div><strong>Matricule :</strong> <span style={{ color: "#2563eb", fontWeight: "700" }}>{selectedReceipt.students?.matricule || "-"}</span></div>
                  <div><strong>Classe :</strong> {selectedReceipt.students?.classe || "-"}</div>
                  <div style={{ gridColumn: "span 2" }}>
                    <strong>Élève :</strong> <span style={{ fontSize: "11px", fontWeight: "700" }}>{nomFormatted} {prenomFormatted}</span>
                    {isAffectedReceipt && <span style={{ color: "#b45309", fontWeight: "700", marginLeft: "6px" }}>(Affecté État)</span>}
                  </div>
                </div>
              );
            })()}

            <div style={{ background: "#fff", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", marginBottom: "12px", fontSize: "10.5px" }}>
              {isIndependentAnnexPayment(selectedReceipt) ? (
                <>
                  {isDortoirPayment(selectedReceipt) && (
                    <div style={{ marginBottom: "3px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Dortoir / Internat, montant versé :</span>
                        <strong>{getDortoirAmount(selectedReceipt).toLocaleString()} CFA</strong>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>Reste à payer (dortoir) :</span>
                        <strong>{getResteDortoir(selectedReceipt, payments).toLocaleString()} CFA</strong>
                      </div>
                    </div>
                  )}

                  {isUniformPayment(selectedReceipt) && (
                    <div style={{ marginTop: "4px", marginBottom: "6px" }}>
                      <strong>Tenues sélectionnées :</strong>
                      {getUniformDetailsFromNotes(selectedReceipt.notes || "").map((detail, index) => (
                        <div key={`${detail.label}-${index}`} style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginTop: "4px", paddingLeft: "8px" }}>
                          <span>{detail.label} — {detail.quantity} × {detail.unitPrice.toLocaleString()} CFA</span>
                          <strong>{detail.total.toLocaleString()} CFA</strong>
                        </div>
                      ))}
                    </div>
                  )}
                  {isExamPayment(selectedReceipt) && (
                    <div style={{ marginTop: "4px", marginBottom: "6px" }}>
                      <strong>Frais de dossier sélectionnés :</strong>
                      {getExamDetailsFromNotes(selectedReceipt.notes || "").map((detail, index) => (
                        <div key={`${detail.label}-${index}`} style={{ display: "flex", justifyContent: "space-between", gap: "12px", marginTop: "4px", paddingLeft: "8px" }}>
                          <span>{detail.label}</span>
                          <strong>{detail.total.toLocaleString()} CFA</strong>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "3px" }}>
                    <span>Montant versé ce jour :</span>
                    <strong style={{ color: selectedReceipt.is_cancelled ? "#dc2626" : "#16a34a" }}>
                      {parseInt(selectedReceipt.amount || selectedReceipt.montant || 0, 10).toLocaleString()} CFA
                    </strong>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "6px" }}>
                    <span>Scolarité :</span>
                    <strong style={{ color: "#16a34a" }}>Inchangée</strong>
                  </div>

                  <hr style={{ margin: "4px 0", border: "0", borderTop: "1px dashed #cbd5e1" }} />
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", fontWeight: "800" }}>
                    <span>RESTE À PAYER (SCOLARITÉ) :</span>
                    <span style={{ color: (selectedReceipt.reste_a_payer || 0) > 0 ? "#dc2626" : "#16a34a" }}>
                      {(selectedReceipt.reste_a_payer || 0).toLocaleString()} CFA
                    </span>
                  </div>
                </>
                          ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "700", borderBottom: "1px solid #e2e8f0", paddingBottom: "4px", marginBottom: "4px" }}>
                    <span>Détails du règlement :</span>
                    <span></span>
                  </div>
                  
                  {/* Calcul de la scolarité payée ce jour = Montant total - inscription - rame */}
                  <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: "8px" }}>
                    <span>Scolarité :</span>
                    <strong>
                      {Math.max(0, parseInt(selectedReceipt.amount || 0, 10) - (selectedReceipt.paye_inscription ? 5000 : 0) - (selectedReceipt.paye_rame ? 3500 : 0)).toLocaleString()} CFA
                    </strong>
                  </div>

                  {selectedReceipt.paye_inscription && (
                    <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: "8px" }}>
                      <span>Droit d'inscription :</span>
                      <strong>5 000 CFA</strong>
                    </div>
                  )}

                  {selectedReceipt.paye_rame && (
                    <div style={{ display: "flex", justifyContent: "space-between", paddingLeft: "8px" }}>
                      <span>Rame de papier :</span>
                      <strong>3 500 CFA</strong>
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px dashed #cbd5e1", marginTop: "6px", paddingTop: "6px" }}>
                    <span>Montant versé ce jour :</span>
                    <strong style={{ color: selectedReceipt.is_cancelled ? "#dc2626" : "#16a34a" }}>
                      {parseInt(selectedReceipt.amount || selectedReceipt.montant || 0, 10).toLocaleString()} CFA
                    </strong>
                  </div>

                  {/* Cumul global */}
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
                    <span>Cumul total réglé :</span>
                    <strong style={{ color: "#2563eb" }}>
                      {(selectedReceipt.cumul_paye || 0).toLocaleString()} CFA
                    </strong>
                  </div>

                  <hr style={{ margin: "4px 0", border: "0", borderTop: "1px dashed #cbd5e1" }} />
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", fontWeight: "800" }}>
                    <span>RESTE À PAYER :</span>
                    <span style={{ color: (selectedReceipt.reste_a_payer || 0) > 0 ? "#dc2626" : "#16a34a" }}>
                      {(selectedReceipt.reste_a_payer || 0).toLocaleString()} CFA
                    </span>
                  </div>
                </div>
              )}  
            </div>

                       <div style={{ textAlign: "center", margin: "10px 0", padding: "6px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", fontWeight: "700", color: "#b91c1c", letterSpacing: "0.3px", textTransform: "uppercase" }}>
                Toute somme versée n'est plus restituable.
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
              <div style={{ textAlign: "center", minWidth: "130px" }}>
                <div style={{ fontWeight: "700", color: "#1e293b", textTransform: "uppercase", fontSize: "9.5px" }}>
                  La Comptabilité
                </div>
              </div>
            </div>

                  <div className="no-print" style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "12px" }}>
              <button onClick={() => setReceiptModalOpen(false)} style={{ padding: "6px 12px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>Fermer</button>
              <button onClick={() => generatePDFReceipt(selectedReceipt)} style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#16a34a", color: "white", fontWeight: "600", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Download size={16} /> Télécharger PDF
              </button>
              <button onClick={() => window.print()} style={{ padding: "6px 14px", borderRadius: "6px", border: "none", background: "#2563eb", color: "white", fontWeight: "600", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <Printer size={16} /> Imprimer Reçu
              </button>
            </div>
          </div>
      </Modal>
    )}

  </div>
);
} 