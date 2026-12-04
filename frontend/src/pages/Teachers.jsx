import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabase"; 
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import Modal from "../components/Modal";
import { Plus, Trash2, Edit, BookOpen, GraduationCap, X } from "lucide-react";

export default function Teachers() {
  // ✅ LA LISTE DES CLASSES EST ICI
  const classesList = [
    "CAP/AP",
    "CAP 1 - Électrotechnique", "CAP 2 - Électrotechnique", "CAP 3 - Électrotechnique",
    "BEP 1 - Électrotechnique", "BEP 2 - Électrotechnique", "Tle F3 - Électrotechnique", "BAC-PRO - Électrotechnique",
    "BEP 1 - Électronique", "BEP 2 - Électronique", "Tle F2 - Électronique",
    "CAP 1 - Génie Civil", "CAP 2 - Génie Civil", "CAP 3 - Génie Civil", "BEP 1 - Génie Civil", "BEP 2 - Génie Civil", "TleF4 - Génie Civil", "BAC-PRO - Génie Civil",
    "CAP 1 - Mécanique Auto (MVA)", "CAP 2 - Mécanique Auto (MVA)", "CAP 3 - Mécanique Auto (MVA)", "BEP 1 - Mécanique Auto (MVA)", "BEP 2 - Mécanique Auto (MVA)", "BAC-PRO - Mécanique Auto (MVA)",
    "BEP 1 / 2nd AB3 - Comptabilité", "BEP 2 - Comptabilité", "TLE G2 - Comptabilité",
    "3ème - Enseignement Général", "4ème - Enseignement Général", "5ème - Enseignement Général", "6ème - Enseignement Général", "2ND AC - Enseignement Général", "1ère D - Enseignement Général", "Tle D - Enseignement Général", "1ère A - Enseignement Général", "Tle A - Enseignement Général"
  ];

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [telephone, setTelephone] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [selectedTeacher, setSelectedTeacher] = useState(null);
  const [assignClass, setAssignClass] = useState("");
  const [assignSubject, setAssignSubject] = useState("");
  const [assignCoef, setAssignCoef] = useState(1);
  const [isAssigning, setIsAssigning] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    // 1. On récupère les profs SANS jointure complexe
    const { data: teachersData, error: teachersError } = await supabase
      .from("enseignants") // Tout en minuscule
      .select("*")
      .order("nom", { ascending: true });

    // 2. On récupère les affectations séparément pour éviter les erreurs 404
    const { data: assignmentsData } = await supabase
      .from("teacher_assignments")
      .select("*");

    // 3. On récupère les matières séparément
    const { data: subjectsData } = await supabase
      .from("matieres") // On suppose que c'est aussi en minuscule
      .select("*")
      .order("name", { ascending: true });

    if (teachersError) {
      console.error("Erreur de chargement des profs:", teachersError);
    }

    // On assemble les données manuellement
    if (teachersData) {
      const teachersWithAssignments = teachersData.map(teacher => {
        const assignments = (assignmentsData || []).filter(a => a.teacher_id === teacher.id);
        return { ...teacher, teacher_assignments: assignments };
      });
      setTeachers(teachersWithAssignments);
    }
    
    if (subjectsData) setSubjects(subjectsData);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const resetForm = () => {
    setNom(""); setPrenom(""); setTelephone("");
    setEditingId(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsEditMode(false);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (teacher) => {
    setNom(teacher.nom);
    setPrenom(teacher.prenom);
    setTelephone(teacher.telephone || teacher.contact || "");
    setEditingId(teacher.id);
    setIsEditMode(true);
    setIsModalOpen(true);
  };

  const handleSubmitTeacher = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!nom || !prenom) return alert("Nom et prénom obligatoires");

    setIsSubmitting(true);
    const payload = { nom: nom.toUpperCase(), prenom, telephone }; 

    try {
      if (isEditMode) {
        const { error } = await supabase.from("enseignants").update(payload).eq("id", editingId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("enseignants").insert([payload]);
        if (error) throw error;
      }
      
      setIsModalOpen(false);
      fetchData();
    } catch (error) {
      console.error("Erreur d'enregistrement :", error);
      alert("Erreur : " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTeacher = async (id) => {
    if (window.confirm("Voulez-vous vraiment supprimer cet enseignant ?")) {
      const { error } = await supabase.from("enseignants").delete().eq("id", id);
      if (error) alert(error.message);
      if (selectedTeacher?.id === id) setSelectedTeacher(null);
      fetchData();
    }
  };

  const handleAddAssignment = async (e) => {
    e.preventDefault();
    if (!selectedTeacher || !assignClass || !assignSubject) return alert("Remplissez tous les champs");

    setIsAssigning(true);
    const { error } = await supabase.from("teacher_assignments").insert([{
      teacher_id: selectedTeacher.id,
      class_name: assignClass,
      subject_id: assignSubject,
      coefficient: parseInt(assignCoef)
    }]);

    if (error) {
      if (error.code === '23505') alert("Ce professeur enseigne déjà cette matière dans cette classe.");
      else alert("Erreur affectation : " + error.message);
    } else {
      // On rafraîchit tout
      fetchData();
      
      // On met à jour le prof sélectionné pour voir la nouvelle affectation
      const { data } = await supabase
        .from("teacher_assignments")
        .select("*")
        .eq("teacher_id", selectedTeacher.id);
      
      if (data) {
        const updatedAssignments = data.map(a => {
          const subj = subjects.find(s => s.id === a.subject_id);
          return { ...a, matiere_nom: subj ? subj.name : "Inconnue" };
        });
        setSelectedTeacher({ ...selectedTeacher, teacher_assignments: updatedAssignments });
      }
      
      setAssignClass(""); setAssignSubject(""); setAssignCoef(1);
    }
    setIsAssigning(false);
  };

  const handleDeleteAssignment = async (assignId) => {
    if (window.confirm("Retirer cette affectation ?")) {
      await supabase.from("teacher_assignments").delete().eq("id", assignId);
      
      const { data } = await supabase
        .from("teacher_assignments")
        .select("*")
        .eq("teacher_id", selectedTeacher.id);
      
      if (data) {
        const updatedAssignments = data.map(a => {
          const subj = subjects.find(s => s.id === a.subject_id);
          return { ...a, matiere_nom: subj ? subj.name : "Inconnue" };
        });
        setSelectedTeacher({ ...selectedTeacher, teacher_assignments: updatedAssignments });
      }
      
      fetchData();
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "#f8fafc" }}>
      <Sidebar />
      <div style={{ flex: 1 }}>
        <Header title="Gestion des Enseignants" />
        
        <div style={{ padding: "30px", display: "flex", gap: "20px", alignItems: "flex-start" }}>
          
          <div style={{ flex: 1, background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ padding: "20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "16px", fontWeight: "600", color: "#1e293b", margin: 0 }}>Corps Enseignant</h2>
              <button onClick={handleOpenAdd} style={{ background: "#2563eb", color: "white", border: "none", padding: "8px 12px", borderRadius: "6px", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", fontWeight: "600" }}>
                <Plus size={16} /> Ajouter
              </button>
            </div>

            <div style={{ maxHeight: "calc(100vh - 200px)", overflowY: "auto" }}>
              {loading ? (
                <p style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Chargement...</p>
              ) : teachers.length === 0 ? (
                <p style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Aucun enseignant enregistré.</p>
              ) : (
                teachers.map(t => (
                  <div 
                    key={t.id} 
                    onClick={() => setSelectedTeacher(t)}
                    style={{ 
                      padding: "15px 20px", 
                      borderBottom: "1px solid #f1f5f9", 
                      cursor: "pointer",
                      background: selectedTeacher?.id === t.id ? "#eff6ff" : "white",
                      borderLeft: selectedTeacher?.id === t.id ? "4px solid #2563eb" : "4px solid transparent"
                    }}
                  >
                    <div style={{ fontWeight: "600", color: "#1e293b" }}>{t.nom} {t.prenom}</div>
                    <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                      {t.teacher_assignments?.length || 0} affectation(s) • {t.telephone || t.contact || "Sans contact"}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ flex: 2, background: "white", borderRadius: "12px", border: "1px solid #e2e8f0", padding: "24px" }}>
            {selectedTeacher ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                  <div>
                    <h2 style={{ fontSize: "20px", fontWeight: "700", color: "#1e293b", margin: "0 0 5px 0" }}>
                      {selectedTeacher.nom} {selectedTeacher.prenom}
                    </h2>
                    <p style={{ color: "#64748b", fontSize: "14px", margin: 0 }}>Contact : {selectedTeacher.telephone || selectedTeacher.contact || "Non renseigné"}</p>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button onClick={() => handleOpenEdit(selectedTeacher)} style={{ background: "#eff6ff", color: "#2563eb", border: "1px solid #bfdbfe", padding: "6px 10px", borderRadius: "6px", cursor: "pointer" }} title="Modifier"><Edit size={16} /></button>
                    <button onClick={() => handleDeleteTeacher(selectedTeacher.id)} style={{ background: "#fee2e2", color: "#dc2626", border: "none", padding: "6px 10px", borderRadius: "6px", cursor: "pointer" }} title="Supprimer"><Trash2 size={16} /></button>
                  </div>
                </div>

                <h3 style={{ fontSize: "14px", fontWeight: "600", color: "#1e293b", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
                  <BookOpen size={18} /> Matières et Classes assignées
                </h3>
                
                <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "30px", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ background: "#f8fafc", borderBottom: "1px solid #e2e8f0", textAlign: "left" }}>
                      <th style={{ padding: "10px" }}>Matière</th>
                      <th style={{ padding: "10px" }}>Classe</th>
                      <th style={{ padding: "10px", textAlign: "center" }}>Coef</th>
                      <th style={{ padding: "10px", textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedTeacher.teacher_assignments?.length === 0 ? (
                      <tr><td colSpan="4" style={{ padding: "20px", textAlign: "center", color: "#64748b" }}>Aucune matière assignée pour le moment.</td></tr>
                    ) : (
                      selectedTeacher.teacher_assignments?.map(a => (
                        <tr key={a.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          {/* On utilise a.matiere_nom ou la jointure locale */}
                          <td style={{ padding: "10px", fontWeight: "600", color: "#2563eb" }}>{a.matiere_nom || subjects.find(s => s.id === a.subject_id)?.name || "Inconnue"}</td>
                          <td style={{ padding: "10px" }}>{a.class_name}</td>
                          <td style={{ padding: "10px", textAlign: "center" }}><span style={{ background: "#f1f5f9", padding: "2px 8px", borderRadius: "4px", fontSize: "12px", fontWeight: "600" }}>{a.coefficient}</span></td>
                          <td style={{ padding: "10px", textAlign: "right" }}>
                            <button onClick={() => handleDeleteAssignment(a.id)} style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer" }}><X size={16} /></button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                <div style={{ background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px", padding: "20px" }}>
                  <h3 style={{ fontSize: "14px", fontWeight: "600", marginBottom: "15px", color: "#1e293b" }}>Nouvelle affectation</h3>
                  <form onSubmit={handleAddAssignment} style={{ display: "flex", gap: "12px", alignItems: "flex-end", flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 200px" }}>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>Matière</label>
                      <select value={assignSubject} onChange={e => setAssignSubject(e.target.value)} required style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                        <option value="">Sélectionner...</option>
                        {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </div>
                    
                    {/* ✅ MODIFICATION ICI : LE MENU DÉROULANT POUR LA CLASSE */}
                    <div style={{ flex: "1 1 150px" }}>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>Classe</label>
                      <select value={assignClass} onChange={e => setAssignClass(e.target.value)} required style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                        <option value="">Sélectionner une classe...</option>
                        {classesList.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>

                    <div style={{ width: "80px" }}>
                      <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>Coef</label>
                      <input type="number" min="1" value={assignCoef} onChange={e => setAssignCoef(e.target.value)} required style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }} />
                    </div>
                    <button type="submit" disabled={isAssigning} style={{ background: "#16a34a", color: "white", border: "none", padding: "9px 16px", borderRadius: "6px", cursor: isAssigning ? "not-allowed" : "pointer", fontWeight: "600", display: "flex", alignItems: "center", gap: "6px" }}>
                      <Plus size={16} /> {isAssigning ? "Ajout..." : "Ajouter"}
                    </button>
                  </form>
                </div>
              </>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", color: "#94a3b8", padding: "60px 20px" }}>
                <GraduationCap size={64} style={{ marginBottom: "20px", opacity: 0.5 }} />
                <p style={{ fontSize: "16px", textAlign: "center" }}>Sélectionnez un enseignant dans la liste de gauche pour gérer ses matières et ses classes.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={isEditMode ? "Modifier l'enseignant" : "Ajouter un enseignant"}>
        <form onSubmit={handleSubmitTeacher}>
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Nom *</label>
            <input type="text" value={nom} onChange={e => setNom(e.target.value)} required style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
          </div>
          <div style={{ marginBottom: "14px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Prénom *</label>
            <input type="text" value={prenom} onChange={e => setPrenom(e.target.value)} required style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
          </div>
          <div style={{ marginBottom: "20px" }}>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "6px" }}>Téléphone / Contact</label>
            <input type="text" value={telephone} onChange={e => setTelephone(e.target.value)} style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1" }} />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: "8px 16px", borderRadius: "6px", border: "1px solid #cbd5e1", background: "white", cursor: "pointer" }}>Annuler</button>
            <button type="submit" disabled={isSubmitting} style={{ padding: "8px 18px", borderRadius: "6px", border: "none", background: isSubmitting ? "#94a3b8" : "#2563eb", color: "white", fontWeight: "600", cursor: isSubmitting ? "not-allowed" : "pointer" }}>
              {isSubmitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}