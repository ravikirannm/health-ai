from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from enum import Enum


# ─── Shared Enums ────────────────────────────────────────────────────────────

class LikelihoodEnum(str, Enum):
    high = "high"
    medium = "medium"
    low = "low"

class RiskLevel(str, Enum):
    none_reported = "none_reported"
    low = "low"
    moderate = "moderate"
    high = "high"
    imminent = "imminent"

class PsychiatricDomainEnum(str, Enum):
    safety = "safety"
    mood = "mood"
    anxiety = "anxiety"
    psychosis = "psychosis"
    trauma = "trauma"
    substance = "substance"
    cognition = "cognition"
    functioning = "functioning"
    somatic = "somatic"
    personality = "personality"
    sleep = "sleep"
    eating = "eating"

class EvidenceLevelEnum(str, Enum):
    fda_approved = "FDA-approved"
    evidence_based_supplement = "evidence-based supplement"
    insufficient_evidence = "insufficient evidence"
    no_credible_evidence = "no credible evidence"

class EvidenceQualityEnum(str, Enum):
    high = "high"
    moderate = "moderate"
    low = "low"
    insufficient = "insufficient"


# ─── Shared Symptom Models (EBSA + PSPA) ────────────────────────────────────

class PatientSymptom(BaseModel):
    Variant: int
    Style: str
    ClinicalPresentation: str
    Duration: str
    Severity: str
    Location: str = ""              # EBSA: anatomical location
    PsychiatricDomain: str = ""     # PSPA: affective/cognitive/behavioral etc.
    OnsetPattern: str
    AssociatedSymptoms: List[str]
    PatientReportedContext: str
    FunctionalImpact: str = ""      # PSPA: work/relationships/self-care
    CoursePattern: str = ""         # PSPA: episodic/chronic/progressive etc.

class PatientSymptomList(BaseModel):
    symptoms: List[PatientSymptom]

class PubMedConfig(BaseModel):
    primary_query: str
    fallback_query: str
    filters: List[str]

class ICD11Config(BaseModel):
    search_terms: List[str]

class MedicalCorpusInput(BaseModel):
    pubmed: PubMedConfig
    icd11: ICD11Config


# ─── PSPA-Specific Models ────────────────────────────────────────────────────

class RiskAssessment(BaseModel):
    suicidal_ideation: RiskLevel = RiskLevel.none_reported
    self_harm_risk: RiskLevel = RiskLevel.none_reported
    harm_to_others: RiskLevel = RiskLevel.none_reported
    protective_factors: List[str] = Field(default_factory=list)
    risk_rationale: str = ""
    safety_screen_needed: bool = True

class PsychiatricFormulation(BaseModel):
    predisposing: List[str] = Field(default_factory=list)
    precipitating: List[str] = Field(default_factory=list)
    perpetuating: List[str] = Field(default_factory=list)
    protective: List[str] = Field(default_factory=list)


# ─── Unified Response Models (EBSA + PSPA) ──────────────────────────────────

class Condition(BaseModel):
    name: str = Field(..., description="Name of the condition")
    icd11_code: str = Field(..., description="ICD-11 diagnostic code")
    dsm5_code: str = Field(default="", description="DSM-5 code (PSPA only)")
    likelihood: LikelihoodEnum
    reasoning: str = Field(..., description="Why this fits the patient data")
    supporting_evidence: str = Field(..., description="Source reference")
    unconfirmed_hallmark_symptoms: List[str] = Field(default_factory=list)
    dsm5_criteria_met: List[str] = Field(default_factory=list, description="PSPA: DSM-5 criteria already reported by patient")

class FollowUp(BaseModel):
    question: str
    psychiatric_domain: str = Field(default="", description="PSPA: safety | mood | anxiety | psychosis | trauma | ...")
    targets_condition: str
    symptom_being_probed: str
    rules_in_if_yes: List[str]
    rules_out_if_no: List[str]
    discriminates_between: List[str]

class RedFlag(BaseModel):
    symptom: str
    associated_condition: str
    action: str

class Test(BaseModel):
    test: str
    reason: str
    targets_condition: str
    test_type: str = Field(default="", description="PSPA: rating_scale | lab | imaging | neuropsychological")

class SymptomAnalysisResponse(BaseModel):
    possible_conditions: List[Condition]
    risk_assessment: Optional[RiskAssessment] = None        # PSPA only
    psychiatric_formulation: Optional[PsychiatricFormulation] = None  # PSPA only
    follow_up_questions: List[FollowUp]
    red_flags: List[RedFlag]
    recommended_tests: List[Test]


# ─── SPIC-Specific Models ────────────────────────────────────────────────────

class DrugInfo(BaseModel):
    name_as_mentioned: str
    generic_name: str = ""
    drug_class: str = ""
    dosage: str = ""
    duration: str = ""
    is_pharmaceutical: bool = True
    candidate_names: List[str] = Field(default_factory=list)

class SPICReformulation(BaseModel):
    variant: int
    style: str
    clinical_presentation: str
    drugs_involved: List[str] = Field(default_factory=list)
    interaction_concern: str = ""
    patient_context: str = ""

class DrugExtractionResult(BaseModel):
    drugs_mentioned: List[DrugInfo]
    reformulations: List[SPICReformulation] = Field(default_factory=list)

class PseudoscienceEvaluation(BaseModel):
    substance: str
    is_pharmaceutical: bool
    evidence_level: EvidenceLevelEnum = EvidenceLevelEnum.no_credible_evidence
    mechanism_known: bool
    reasoning: str
    flagged_as_pseudoscience: bool

class PICOResult(BaseModel):
    population: Optional[str] = None
    intervention: Optional[str] = None
    comparison: Optional[str] = None
    outcome: Optional[str] = None
    evidence_quality: EvidenceQualityEnum = EvidenceQualityEnum.insufficient
    key_findings: Optional[str] = None
    supporting_pmids: List[str] = Field(default_factory=list)

class StringListResponse(BaseModel):
    items: List[str]

class DrugMappingResponse(BaseModel):
    brand_molecule_map: Dict[str, Optional[str]]
