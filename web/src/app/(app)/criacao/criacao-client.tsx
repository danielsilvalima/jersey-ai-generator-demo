"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Check,
  FileText,
  ImageIcon,
  Layers,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useFeedback } from "@/components/feedback/feedback-provider";
import { apiFetch, getApiUserMessage, readApiJson } from "@/lib/api";
import { clearAuthToken, getAuthToken } from "@/lib/auth";
import { HIDE_LEGACY_COMPOSITE_FIELDS, DEFAULT_HIDDEN_COMPOSITE_PROMPT, ENABLE_MOCKUP_EXTRA_ASSETS } from "@/lib/feature-flags";
import { loadBrandPalette, saveBrandPalette, type BrandPaletteV1 } from "@/lib/brand-storage";
import { downloadStudioGenerationZip, generationFromErrorBody, normalizeGenerationItem } from "@/lib/studio-generations";
import { splitEnrichedPrompt } from "@/lib/prompt-display";
import ColorSwatchField from "@/components/brand/color-swatch-field";
import GenerationResultLoader from "@/components/criacao/generation-result-loader";
import FourPanelPreview from "@/components/criacao/four-panel-preview";
import ExtraAssetMockupEditor from "@/components/criacao/extra-asset-mockup-editor";
import {
  isMockupAssetFace,
  isMockupAssetKind,
  placementFromStored,
  toExtraAssetsClientDocument,
  type ExtraAssetLayer,
} from "@/lib/extra-assets";

type BrandPalette = BrandPaletteV1;

type Generation = {
  id: number;
  prompt: string;
  enrichedPrompt: string | null;
  ideogramPrompt?: string | null;
  style: string;
  shirtModel: string;
  brandPalette: BrandPalette;
  status: string;
  artPngPath: string | null;
  mockupJpgPath: string | null;
  matrizPngPath: string | null;
  outputMode?: string | null;
  ideogramWarning?: string | null;
  clientBrief?: {
    clubName?: string;
    playerNumber?: string;
    playerName?: string;
    productionNotes?: string;
    teeReferenceMode?: "replace_logos" | "mockup_ready";
    colorMode?: "keep_reference" | "apply_palette";
  } | null;
  elementPositions?: Record<string, boolean> | null;
  moldPanels?: Record<string, boolean> | null;
  moldOnly?: boolean | null;
  extraAssets?: {
    assets?: Array<{
      id: string;
      clientUploadKey?: string;
      kind?: string;
      file?: { filename?: string };
      placement?: {
        face?: string;
        xRatio?: number;
        yRatio?: number;
        widthRatio?: number;
        heightRatio?: number;
        rotationDeg?: number;
      };
      zIndex?: number;
      opacity?: number;
      instruction?: string;
    }>;
  } | null;
  productType?: "football_kit" | "normal_shirt" | null;
  referenceFiles?: Array<{ filename?: string; relativePath?: string }> | null;
  mockup3dReferenceFile?: { filename?: string; relativePath?: string } | null;
  mockup3DReferenceFile?: { filename?: string; relativePath?: string } | null;
};

const ESTILOS = [
  { value: "cristao", label: "Cristão" },
  { value: "streetwear", label: "Streetwear" },
  { value: "anime", label: "Anime" },
  { value: "infantil", label: "Infantil" },
  { value: "minimalista", label: "Minimalista" },
  { value: "premium", label: "Premium" },
  { value: "oversized", label: "Oversized" },
] as const;

const GOLAS = [
  { value: "gola_classica", label: "Gola clássica (careca)" },
  { value: "gola_v", label: "Gola V" },
  { value: "gola_padre", label: "Gola padre" },
  { value: "gola_polo", label: "Gola polo" },
  { value: "gola_italiana", label: "Gola italiana" },
  { value: "gola_canoa", label: "Gola canoa" },
] as const;

type GolaValue = (typeof GOLAS)[number]["value"];

function mockupMetaFromGeneration(gen: Generation) {
  return gen.mockup3dReferenceFile ?? gen.mockup3DReferenceFile ?? null;
}

function isReusableGeneration(gen: Generation | null) {
  return (
    Boolean(gen?.id) &&
    (gen?.status === "failed" || gen?.status === "completed" || gen?.status === "approved")
  );
}

function normalizeGola(raw: string | undefined | null): GolaValue {
  if (raw === "gola_v") return "gola_v";
  if (raw === "gola_padre") return "gola_padre";
  if (raw === "gola_polo") return "gola_polo";
  if (raw === "gola_italiana") return "gola_italiana";
  if (raw === "gola_canoa") return "gola_canoa";
  if (raw === "gola_classica" || raw === "gola_redonda") return "gola_classica";
  return "gola_classica";
}

const TABS = [
  { id: "dados", label: "Dados do cliente", icon: Building2 },
  { id: "elementos", label: "Referência", icon: ImageIcon },
  { id: "molde", label: "Arte para impressão", icon: Printer },
  { id: "ia", label: "Geração", icon: Sparkles },
] as const;

type TabId = (typeof TABS)[number]["id"];

const MOLD_PANEL_KEYS = [
  "painel_frente",
  "painel_costas",
  "manga_e",
  "manga_d",
] as const;
type MoldPanelKey = (typeof MOLD_PANEL_KEYS)[number];

const MOLD_PANEL_LABELS: Record<MoldPanelKey, string> = {
  painel_frente: "Painel frente",
  painel_costas: "Painel costas",
  manga_e: "Manga E",
  manga_d: "Manga D",
};

type ReferencePlacement = "frente" | "costas" | "ambos";

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;

type ReferenceUpload = {
  id: string;
  file: File | null;
  name: string;
  size: number;
  previewUrl: string | null;
};

function isAllowedReferenceFile(file: File): boolean {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return ["png", "jpg", "jpeg", "svg", "pdf"].includes(ext);
}

function isAllowedPrintShopLogoFile(file: File): boolean {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return ["png", "jpg", "jpeg", "svg"].includes(ext);
}

function isAllowedMockup3dFile(file: File): boolean {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return ["png", "jpg", "jpeg", "webp"].includes(ext);
}

function isReferenceAiMode(enrichedPrompt: string | null | undefined): boolean {
  return Boolean(
    enrichedPrompt?.includes("[EstampaFlow — modo referência + composição local]") ||
      enrichedPrompt?.includes("[EstampaFlow — modo referência + IA") ||
      enrichedPrompt?.includes("[EstampaFlow - modo catalog_composite_v1]") ||
      enrichedPrompt?.includes("[EstampaFlow - modo catalog_composite_v2]") ||
      enrichedPrompt?.includes("[EstampaFlow - modo catalog_composite_tee_v2]") ||
      enrichedPrompt?.includes("[EstampaFlow - modo catalog_composite_v3]") ||
      enrichedPrompt?.includes("[EstampaFlow - modo catalog_composite_tee_v3]")
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function CriacaoClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const feedback = useFeedback();
  const [tab, setTab] = useState<TabId>("dados");

  const [clientName, setClientName] = useState("");
  const [playerName, setPlayerName] = useState("");
  const [playerNumber, setPlayerNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [referencePlacement, setReferencePlacement] = useState<ReferencePlacement>("frente");

  const [referenceFiles, setReferenceFiles] = useState<ReferenceUpload[]>([]);
  const [referenceDropActive, setReferenceDropActive] = useState(false);
  const referenceDragDepth = useRef(0);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const referenceFilesRef = useRef<ReferenceUpload[]>([]);
  const prevReferenceCountRef = useRef(0);

  const [printShopLogo, setPrintShopLogo] = useState<ReferenceUpload | null>(null);
  const printShopLogoInputRef = useRef<HTMLInputElement>(null);
  const [mockup3d, setMockup3d] = useState<ReferenceUpload | null>(null);
  const mockup3dInputRef = useRef<HTMLInputElement>(null);
  const [extraAssetLayers, setExtraAssetLayers] = useState<ExtraAssetLayer[]>([]);
  const [artLayout, setArtLayout] = useState<"crest_centered" | "all_over_pattern">(
    "crest_centered",
  );
  const [patternBrief, setPatternBrief] = useState("");
  const [teamNamePlacement, setTeamNamePlacement] = useState<"front" | "back" | "both">("back");
  /** V1 = gabarito técnico; V2 = retângulos 60×80 / mangas 25×55. */
  const [catalogCompositeVersion, setCatalogCompositeVersion] = useState<"v1" | "v2">("v2");

  useEffect(() => {
    referenceFilesRef.current = referenceFiles;
  }, [referenceFiles]);

  useEffect(() => {
    return () => {
      referenceFilesRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, []);

  useEffect(() => {
    return () => {
      if (printShopLogo?.previewUrl) URL.revokeObjectURL(printShopLogo.previewUrl);
    };
  }, [printShopLogo]);

  useEffect(() => {
    return () => {
      if (mockup3d?.previewUrl) URL.revokeObjectURL(mockup3d.previewUrl);
    };
  }, [mockup3d]);

  const extraAssetLayersRef = useRef<ExtraAssetLayer[]>([]);
  extraAssetLayersRef.current = extraAssetLayers;
  useEffect(() => {
    return () => {
      extraAssetLayersRef.current.forEach((layer) => {
        if (layer.previewUrl.startsWith("blob:")) URL.revokeObjectURL(layer.previewUrl);
      });
    };
  }, []);

  function addReferenceFiles(fileList: FileList | File[] | null) {
    if (!fileList?.length) return;
    const files = Array.from(fileList as ArrayLike<File>);
    const messages: string[] = [];
    const additions: ReferenceUpload[] = [];
    const stamp = Date.now();
    files.forEach((file, i) => {
      if (file.size > MAX_REFERENCE_BYTES) {
        messages.push(`“${file.name}” ultrapassa 10 MB.`);
        return;
      }
      if (!isAllowedReferenceFile(file)) {
        messages.push(`“${file.name}” use PNG, JPG, SVG ou PDF.`);
        return;
      }
      const id = `${stamp}-${i}-${file.name}`;
      let previewUrl: string | null = null;
      if (file.type.startsWith("image/")) {
        previewUrl = URL.createObjectURL(file);
      }
      additions.push({ id, file, name: file.name, size: file.size, previewUrl });
    });
    if (messages.length) {
      feedback.error(messages.join(" "));
    }
    if (additions.length) {
      setReferenceFiles((prev) => [...prev, ...additions]);
      feedback.success(
        additions.length === 1
          ? `Referência “${additions[0].name}” adicionada.`
          : `${additions.length} referências adicionadas.`,
      );
    }
  }

  function removeReferenceFile(id: string) {
    setReferenceFiles((prev) => {
      const item = prev.find((x) => x.id === id);
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  }

  function setPrintShopLogoFile(file: File | null) {
    if (!file) {
      setPrintShopLogo((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return null;
      });
      return;
    }
    if (file.size > MAX_REFERENCE_BYTES) {
      feedback.error(`“${file.name}” ultrapassa 10 MB.`);
      return;
    }
    if (!isAllowedPrintShopLogoFile(file)) {
      feedback.error(`“${file.name}”: use PNG, JPG ou SVG para a logo da estamparia.`);
      return;
    }
    setPrintShopLogo((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      return { id: `logo-${Date.now()}`, file, name: file.name, size: file.size, previewUrl };
    });
    feedback.success(`Logo / estampa da marca “${file.name}” adicionada.`);
  }

  function removePrintShopLogo() {
    setPrintShopLogoFile(null);
  }

  function setMockup3dFile(file: File | null) {
    if (!file) {
      setMockup3d((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return null;
      });
      return;
    }
    if (file.size > MAX_REFERENCE_BYTES) {
      feedback.error(`“${file.name}” ultrapassa 10 MB.`);
      return;
    }
    if (!isAllowedMockup3dFile(file)) {
      feedback.error(`“${file.name}”: use PNG, JPG ou WEBP para o mockup 3D.`);
      return;
    }
    setMockup3d((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : null;
      return { id: `mockup3d-${Date.now()}`, file, name: file.name, size: file.size, previewUrl };
    });
    feedback.success(`Mockup 3D “${file.name}” adicionado.`);
  }

  function removeMockup3d() {
    setMockup3dFile(null);
  }

  const [moldPanels, setMoldPanels] = useState<Record<MoldPanelKey, boolean>>({
    painel_frente: true,
    painel_costas: true,
    manga_e: true,
    manga_d: true,
  });

  const [productionMode, setProductionMode] = useState<"sublimation_total" | "chest_print">(
    "sublimation_total",
  );
  /** football_kit = fluxo soccer (default); normal_shirt = camisa comum (tee). */
  const [productType, setProductType] = useState<"football_kit" | "normal_shirt">("football_kit");
  const isNormalShirt = productType === "normal_shirt";
  /**
   * replace_logos = descartar logos do mockup e aplicar logo da referência (maioria).
   * mockup_ready = mockup já correto; só fundo + logo da estamparia.
   */
  const [teeReferenceMode, setTeeReferenceMode] = useState<"replace_logos" | "mockup_ready">(
    "replace_logos",
  );
  /** keep_reference = cores das imagens; apply_palette = primaria/secundaria no prompt. */
  const [colorMode, setColorMode] = useState<"keep_reference" | "apply_palette">("keep_reference");
  const [palette, setPalette] = useState<BrandPalette>(() => ({
    ...loadBrandPalette(),
    // Destaque não é mais exposto nesta UI simplificada.
    destaque: "",
  }));

  function toggleMoldPanel(key: MoldPanelKey) {
    setMoldPanels((prev) => {
      const selected = MOLD_PANEL_KEYS.filter((k) => prev[k]).length;
      if (prev[key] && selected <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  }

  const [prompt, setPrompt] = useState(
    HIDE_LEGACY_COMPOSITE_FIELDS
      ? DEFAULT_HIDDEN_COMPOSITE_PROMPT
      : "Uniforme sublimacao total: frente com tipografia bold e faixa diagonal azul, costas com numero 25 grande, mangas com padrao graffiti",
  );
  const [style, setStyle] = useState<(typeof ESTILOS)[number]["value"]>("streetwear");
  const [shirtModel, setShirtModel] = useState<GolaValue>("gola_classica");

  const [generation, setGeneration] = useState<Generation | null>(null);
  const [artUrl, setArtUrl] = useState<string | null>(null);
  const [mockUrl, setMockUrl] = useState<string | null>(null);
  const [matrizUrl, setMatrizUrl] = useState<string | null>(null);
  const [moldOnly, setMoldOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState<"generate" | "regenerate" | null>(null);
  const [ideogramWarning, setIdeogramWarning] = useState<string | null>(null);
  const loadedGenerationIdRef = useRef<number | null>(null);

  const artBlobRef = useRef<string | null>(null);
  const mockBlobRef = useRef<string | null>(null);
  const matrizBlobRef = useRef<string | null>(null);

  useEffect(() => {
    artBlobRef.current = artUrl;
  }, [artUrl]);

  useEffect(() => {
    mockBlobRef.current = mockUrl;
  }, [mockUrl]);

  useEffect(() => {
    matrizBlobRef.current = matrizUrl;
  }, [matrizUrl]);

  useEffect(() => {
    return () => {
      if (artBlobRef.current) URL.revokeObjectURL(artBlobRef.current);
      if (mockBlobRef.current) URL.revokeObjectURL(mockBlobRef.current);
      if (matrizBlobRef.current) URL.revokeObjectURL(matrizBlobRef.current);
    };
  }, []);

  useEffect(() => {
    const prev = prevReferenceCountRef.current
    prevReferenceCountRef.current = referenceFiles.length
    if (prev === 0 && referenceFiles.length > 0) {
      setPrompt((current) => {
        const defaultSports =
          "Uniforme sublimacao total: frente com tipografia bold e faixa diagonal azul, costas com numero 25 grande, mangas com padrao graffiti";
        if (current === defaultSports || current.trim().length < 20) {
          //return "Gere uma camisa utilizando a referência";
          return "";
        }
        return current;
      });
      setMoldOnly(false);
      setProductionMode("sublimation_total");
    }
  }, [referenceFiles.length]);

  const generationIdQuery = searchParams.get("id");

  useEffect(() => {
    const raw = generationIdQuery;
    const id = raw ? Number(raw) : Number.NaN;
    if (!Number.isFinite(id) || id <= 0) return;
    if (loadedGenerationIdRef.current === id) return;
    const authToken = getAuthToken();
    if (!authToken) return;
    loadedGenerationIdRef.current = id;

    void (async () => {
      setBusy(true);
      try {
        const res = await apiFetch(`/api/v1/studio/generations/${id}`, { token: authToken });
        const { data: body, parseError } = await readApiJson<unknown>(res);
        const gen = normalizeGenerationItem<Generation>(body);
        if (!res.ok || !gen) {
          feedback.apiError(res, body, { parseError });
          return;
        }
        setPrompt(
          HIDE_LEGACY_COMPOSITE_FIELDS
            ? DEFAULT_HIDDEN_COMPOSITE_PROMPT
            : gen.prompt || DEFAULT_HIDDEN_COMPOSITE_PROMPT,
        );
        setStyle(gen.style as (typeof ESTILOS)[number]["value"]);
        setShirtModel(normalizeGola(gen.shirtModel));
        setPalette(gen.brandPalette);
        saveBrandPalette(gen.brandPalette);
        if (gen.clientBrief) {
          setClientName(gen.clientBrief.clubName ?? "");
          setPlayerName(gen.clientBrief.playerName ?? "");
          setPlayerNumber(gen.clientBrief.playerNumber ?? "");
          setNotes(gen.clientBrief.productionNotes ?? "");
        }
        if (gen.elementPositions) {
          const front = gen.elementPositions.frente !== false;
          const back = gen.elementPositions.costas === true;
          if (front && back) setReferencePlacement("ambos");
          else if (back && !front) setReferencePlacement("costas");
          else setReferencePlacement("frente");
        }
        if (gen.moldPanels) {
          setMoldPanels((prev) => ({
            ...prev,
            painel_frente: gen.moldPanels?.painel_frente !== false,
            painel_costas: gen.moldPanels?.painel_costas !== false,
            manga_e: gen.moldPanels?.manga_e !== false,
            manga_d: gen.moldPanels?.manga_d !== false,
          }));
          setProductionMode("sublimation_total");
        } else if (
          gen.outputMode === "catalog_composite_v1" ||
          gen.outputMode === "catalog_composite_v2" ||
          gen.outputMode === "catalog_composite_tee_v2" ||
          gen.outputMode === "catalog_composite_v3" ||
          gen.outputMode === "catalog_composite_tee_v3"
        ) {
          setProductionMode("sublimation_total");
        } else {
          setProductionMode("chest_print");
        }
        setProductType(
          gen.productType === "normal_shirt" ||
            gen.outputMode === "catalog_composite_tee_v2" ||
            gen.outputMode === "catalog_composite_tee_v3"
            ? "normal_shirt"
            : "football_kit",
        );
        const briefMode = gen.clientBrief?.teeReferenceMode;
        setTeeReferenceMode(briefMode === "mockup_ready" ? "mockup_ready" : "replace_logos");
        setColorMode(
          gen.clientBrief?.colorMode === "apply_palette" ? "apply_palette" : "keep_reference",
        );
        if (gen.outputMode === "catalog_composite_v1") {
          setCatalogCompositeVersion("v1");
        } else {
          setCatalogCompositeVersion("v2");
        }
        if (gen.moldOnly) setMoldOnly(true);
        const storedRefs = Array.isArray(gen.referenceFiles) ? gen.referenceFiles : [];
        if (storedRefs.length > 0) {
          const restoredRefs: ReferenceUpload[] = [];
          for (let index = 0; index < storedRefs.length; index += 1) {
            const stored = storedRefs[index];
            const name = stored.filename || `referencia-${index + 1}`;
            const previewRes = await apiFetch(
              `/api/v1/studio/generations/${id}/preview/input-reference/${index}`,
              { token: authToken },
            );
            let previewUrl: string | null = null;
            if (previewRes.ok) {
              const blob = await previewRes.blob();
              previewUrl = URL.createObjectURL(blob);
            }
            restoredRefs.push({
              id: `stored-ref-${id}-${index}`,
              file: null,
              name,
              size: 0,
              previewUrl,
            });
          }
          setReferenceFiles(restoredRefs);
        }
        const mockupMeta = mockupMetaFromGeneration(gen);
        const mockupPreviewRes = await apiFetch(
          `/api/v1/studio/generations/${id}/preview/input-mockup3d`,
          { token: authToken },
        );
        let mockupPreviewUrl: string | null = null;
        if (mockupPreviewRes.ok) {
          const blob = await mockupPreviewRes.blob();
          mockupPreviewUrl = URL.createObjectURL(blob);
        }
        if (mockupMeta || mockupPreviewUrl) {
          setMockup3d({
            id: `stored-mockup3d-${id}`,
            file: null,
            name: mockupMeta?.filename || "mockup3d.jpeg",
            size: 0,
            previewUrl: mockupPreviewUrl,
          });
        }
        if (ENABLE_MOCKUP_EXTRA_ASSETS && gen.extraAssets?.assets?.length) {
          const restored: ExtraAssetLayer[] = [];
          for (const asset of gen.extraAssets.assets) {
            if (!asset.id) continue;
            const previewRes = await apiFetch(
              `/api/v1/studio/generations/${id}/assets/${encodeURIComponent(asset.id)}/preview`,
              { token: authToken },
            );
            if (!previewRes.ok) continue;
            const blob = await previewRes.blob();
            restored.push({
              id: asset.id,
              clientUploadKey: asset.clientUploadKey || asset.file?.filename || `${asset.id}.png`,
              kind: isMockupAssetKind(asset.kind) ? asset.kind : "custom",
              file: null,
              previewUrl: URL.createObjectURL(blob),
              placement: placementFromStored(
                isMockupAssetFace(asset.placement?.face) ? asset.placement.face : "front",
                asset.placement,
              ),
              zIndex: typeof asset.zIndex === "number" ? asset.zIndex : restored.length,
              opacity: typeof asset.opacity === "number" ? asset.opacity : 1,
              instruction: asset.instruction,
            });
          }
          setExtraAssetLayers(restored);
        }
        setGeneration(gen);
        setTab("ia");
        if (gen.status === "failed") {
          feedback.error(
            "Esta geração falhou. Briefing e imagens já enviadas ficaram neste pedido — recarregue os créditos se for limite e use Tentar novamente, sem precisar anexar de novo.",
          );
        } else {
          const previews = await loadPreviews(id, authToken, Boolean(gen.matrizPngPath));
          if (!previews.ok) feedback.error(previews.message);
        }
      } catch (err) {
        loadedGenerationIdRef.current = null;
        feedback.networkError(err);
      } finally {
        setBusy(false);
      }
    })();
  }, [feedback, generationIdQuery]);

  async function loadPreviews(
    id: number,
    authToken: string,
    hasPanels = false,
  ): Promise<{ ok: true } | { ok: false; message: string }> {
    setArtUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMockUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMatrizUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    // V2: 4 painéis. Composto: arte única.
    if (hasPanels) {
      const rSheet = await apiFetch(`/api/v1/studio/generations/${id}/preview/thumb`, {
        token: authToken,
      });
      if (rSheet.ok) {
        const b = await rSheet.blob();
        setMatrizUrl(URL.createObjectURL(b));
      }
      return { ok: true };
    }

    const rArt = await apiFetch(`/api/v1/studio/generations/${id}/preview/art`, {
      token: authToken,
    });
    if (rArt.ok) {
      const b = await rArt.blob();
      setArtUrl(URL.createObjectURL(b));
      return { ok: true };
    }
    const { data: artBody, parseError: artParseErr } = await readApiJson<unknown>(rArt);
    return {
      ok: false,
      message: getApiUserMessage(rArt, artBody, { parseError: artParseErr }),
    };
  }

  function validateGerar(): boolean {
    if (HIDE_LEGACY_COMPOSITE_FIELDS) {
      const hasRefs = referenceFiles.length > 0 || Boolean(generation?.referenceFiles?.length);
      const hasMockup =
        mockup3d !== null ||
        extraAssetLayers.length > 0 ||
        Boolean(generation && mockupMetaFromGeneration(generation));
      if (productionMode === "sublimation_total") {
        if (!hasRefs) {
          feedback.error("Envie a referência de design da camisa.");
          return false;
        }
        if (!hasMockup) {
          feedback.error("Envie o mockup 3D base (boneco/manequim) para o modo composto.");
          return false;
        }
      }
      return true;
    }

    if (prompt.trim().length < 3) {
      feedback.error("Descreva o estilo da camisa no prompt.");
      return false;
    }
    return true;
  }

  function askGerar() {
    if (busy) return;
    if (!validateGerar()) return;
    setConfirmAction(isReusableGeneration(generation) ? "regenerate" : "generate");
  }

  function askNovaVersao() {
    if (busy || !generation) return;
    if (generation.status === "processing") {
      feedback.error("Aguarde a geração atual terminar.");
      return;
    }
    setConfirmAction("regenerate");
  }

  async function submitGeneration(mode: "create" | "retry") {
    const authToken = getAuthToken();
    if (!authToken) return;
    const resolvedMode = isReusableGeneration(generation) ? "retry" : mode;
    if (resolvedMode === "retry" && !generation?.id) return;

    if (!validateGerar()) return;

    const retryId = generation?.id;
    saveBrandPalette(palette);
    setBusy(true);
    setIdeogramWarning(null);
    if (resolvedMode === "create") {
      setGeneration(null);
    } else {
      setGeneration((g) => (g ? { ...g, status: "processing" } : g));
    }
    setArtUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMockUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setMatrizUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    try {
      const placement =
        referencePlacement === "ambos"
          ? { frente: true, costas: true }
          : referencePlacement === "costas"
            ? { frente: false, costas: true }
            : { frente: true, costas: false };

      const resolvedPrompt =
        HIDE_LEGACY_COMPOSITE_FIELDS || prompt.trim().length < 3
          ? DEFAULT_HIDDEN_COMPOSITE_PROMPT
          : prompt.trim();

      const payload = {
        prompt: resolvedPrompt,
        style,
        shirtModel,
        brandPalette:
          colorMode === "apply_palette"
            ? { primaria: palette.primaria, secundaria: palette.secundaria, destaque: "" }
            : { primaria: "#1A1A1A", secundaria: "#FFFFFF", destaque: "" },
        productType,
        colorMode,
        teeReferenceMode: isNormalShirt ? teeReferenceMode : undefined,
        clientBrief: isNormalShirt
          ? HIDE_LEGACY_COMPOSITE_FIELDS
            ? { teeReferenceMode, colorMode }
            : {
                productionNotes: notes.trim() || undefined,
                teeReferenceMode,
                colorMode,
              }
          : {
              clubName: clientName.trim() || undefined,
              playerName: playerName.trim() || undefined,
              playerNumber: playerNumber.trim() || undefined,
              colorMode,
              ...(HIDE_LEGACY_COMPOSITE_FIELDS
                ? {}
                : { productionNotes: notes.trim() || undefined }),
            },
        elementPositions: {
          frente: placement.frente,
          costas: placement.costas,
          manga: false,
          shorts: false,
        },
        productionMode,
        moldPanels:
          productionMode === "sublimation_total"
            ? {
                painel_frente: moldPanels.painel_frente,
                painel_costas: moldPanels.painel_costas,
                manga_e: moldPanels.manga_e,
                manga_d: moldPanels.manga_d,
                painel_gola: false,
                calcao_c: false,
                calcao_f: false,
              }
            : undefined,
        moldOnly: HIDE_LEGACY_COMPOSITE_FIELDS ? false : moldOnly,
        artLayout,
        patternBrief: HIDE_LEGACY_COMPOSITE_FIELDS
          ? undefined
          : patternBrief.trim() || undefined,
        teamNamePlacement,
        outputMode:
          HIDE_LEGACY_COMPOSITE_FIELDS && productionMode === "sublimation_total"
            ? isNormalShirt
              ? "catalog_composite_tee_v2"
              : catalogCompositeVersion === "v2"
                ? "catalog_composite_v2"
                : "catalog_composite_v1"
            : "legacy",
        extraAssets: ENABLE_MOCKUP_EXTRA_ASSETS
          ? toExtraAssetsClientDocument(extraAssetLayers) ?? undefined
          : undefined,
      };

      const path =
        resolvedMode === "retry" && retryId
          ? `/api/v1/studio/generations/${retryId}/regenerate`
          : "/api/v1/studio/generations";

      let res: Response;
      const extraFiles = extraAssetLayers.filter((layer) => layer.file);
      const localRefs = referenceFiles.filter((ref) => ref.file);
      const useMultipart =
        localRefs.length > 0 ||
        Boolean(printShopLogo?.file) ||
        Boolean(mockup3d?.file) ||
        extraFiles.length > 0;
      if (useMultipart) {
        const fd = new FormData();
        fd.append("payload", JSON.stringify(payload));
        for (const ref of localRefs) {
          fd.append("references", ref.file as File);
        }
        if (printShopLogo?.file) {
          fd.append("printShopLogo", printShopLogo.file);
        }
        if (mockup3d?.file) {
          fd.append("mockup3dReference", mockup3d.file);
        }
        for (const layer of extraFiles) {
          fd.append("extraAssetFiles", layer.file as File, layer.clientUploadKey);
        }
        res = await apiFetch(path, {
          method: "POST",
          token: authToken,
          formData: fd,
        });
      } else {
        res = await apiFetch(path, {
          method: "POST",
          token: authToken,
          json: payload,
        });
      }
      const { data: body, parseError } = await readApiJson<unknown>(res);
      if (res.status === 401) {
        clearAuthToken();
        feedback.error("Sessão expirada ou inválida. Faça login novamente.");
        router.replace("/login");
        return;
      }
      if (!res.ok) {
        const failedGen = generationFromErrorBody<Generation>(body);
        if (failedGen?.id) {
          setGeneration(failedGen);
          loadedGenerationIdRef.current = failedGen.id;
          router.replace(`/criacao?id=${failedGen.id}`);
        }
        feedback.apiError(res, body, { parseError });
        return;
      }
      const gen = normalizeGenerationItem<Generation>(body);
      if (!gen?.id) {
        feedback.error(
          "A API respondeu sem os dados da geração. Confira se o backend está atualizado ou tente gerar de novo.",
        );
        return;
      }
      setGeneration(gen);
      setIdeogramWarning(gen.ideogramWarning ?? null);
      loadedGenerationIdRef.current = gen.id;
      router.replace(`/criacao?id=${gen.id}`);
      const previews = await loadPreviews(gen.id, authToken, Boolean(gen.matrizPngPath));
      if (!previews.ok) {
        feedback.error(previews.message);
      } else if (resolvedMode === "retry") {
        feedback.success(
          gen.id === retryId
            ? `Pedido #${gen.id} reenviado no mesmo registro. Veja o resultado ao lado.`
            : `Nova arte #${gen.id} gerada com as imagens deste pedido.`,
        );
      } else {
        feedback.success(
          referenceFiles.length > 0 && productionMode === "sublimation_total"
            ? moldOnly
              ? "4 painéis gerados (composição local). Veja frente, costas e mangas ao lado."
              : "4 painéis gerados via motor de imagem. Veja frente, costas e mangas ao lado."
            : referenceFiles.length > 0
              ? "Arte gerada a partir da referência."
              : gen.matrizPngPath
                ? "4 painéis gerados. Veja as prévias ao lado."
                : "Arte gerada.",
        );
      }
    } catch (err) {
      feedback.networkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function gerar() {
    return submitGeneration("create");
  }

  async function retryFailed() {
    return submitGeneration("retry");
  }

  async function aprovar() {
    const authToken = getAuthToken();
    if (!authToken || !generation) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/v1/studio/generations/${generation.id}/approve`, {
        method: "POST",
        token: authToken,
      });
      const { data: body, parseError } = await readApiJson<unknown>(res);
      if (res.status === 401) {
        clearAuthToken();
        feedback.error("Sessão expirada ou inválida. Faça login novamente.");
        router.replace("/login");
        return;
      }
      if (!res.ok) {
        feedback.apiError(res, body, { parseError });
        return;
      }
      const approved = normalizeGenerationItem<Generation>(body);
      if (approved) setGeneration(approved);
      feedback.success("Arte aprovada. Agora você pode baixar o pacote completo.");
    } catch (err) {
      feedback.networkError(err);
    } finally {
      setBusy(false);
    }
  }

  async function baixarZip() {
    const authToken = getAuthToken();
    if (!authToken || !generation) return;
    setBusy(true);
    try {
      const r = await downloadStudioGenerationZip(authToken, generation.id);
      if (!r.ok) {
        if (r.unauthorized) {
          clearAuthToken();
          feedback.error("Sessão expirada ou inválida. Faça login novamente.");
          router.replace("/login");
          return;
        }
        feedback.error(r.message);
        return;
      }
      feedback.success("Download do pacote iniciado. Verifique a pasta de downloads do navegador.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 font-[family-name:var(--font-montserrat)]">
      <div>
        <div className="flex items-center gap-2 text-accent-400">
          <Layers className="h-5 w-5" />
          <span className="text-xs font-semibold uppercase tracking-widest">
            Módulos (sublimação / uniforme)
          </span>
        </div>
        <h1 className="mt-2 font-[family-name:var(--font-bebas)] text-3xl tracking-wide text-white md:text-4xl">
          Criação de artes
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-400 md:text-base">
          Organize o briefing: dados do cliente, elementos visuais, molde para impressão e geração
          com IA — o mockup aparece na própria etapa de geração após criar a arte. Envie arquivos em
          PNG, JPG, SVG ou PDF de até 10 MB por arquivo.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                active
                  ? "border border-[var(--color-border-strong)] bg-accent-600/15 text-accent-300"
                  : "text-zinc-400 hover:bg-white/5 hover:text-zinc-100"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 opacity-90" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "dados" ? (
        <section
          className={`card-surface grid gap-6 rounded-2xl p-6 md:p-8 ${
            HIDE_LEGACY_COMPOSITE_FIELDS ? "md:grid-cols-1 max-w-2xl" : "md:grid-cols-2"
          }`}
        >
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Identificação do projeto</h2>
            <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-300">Tipo de camisa</legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="productType"
                    checked={productType === "football_kit"}
                    onChange={() => setProductType("football_kit")}
                  />
                  <span className="text-zinc-200">Camisa de futebol</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="productType"
                    checked={productType === "normal_shirt"}
                    onChange={() => setProductType("normal_shirt")}
                  />
                  <span className="text-zinc-200">Camisa normal</span>
                </label>
              </div>
              <p className="text-xs text-zinc-500">
                {isNormalShirt
                  ? "Mockup 3D de t-shirt (frente e costas), sem bermuda/meia. Use um mockup de camisa comum."
                  : "Mockup 3D de uniforme (kit) com frente e costas. Use um mockup de camisa de futebol."}
              </p>
            </fieldset>
            {isNormalShirt ? (
              <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
                <legend className="px-1 text-sm font-medium text-zinc-300">
                  Como usar a referência / mockup
                </legend>
                <div className="flex flex-col gap-3">
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="teeReferenceMode"
                      className="mt-1"
                      checked={teeReferenceMode === "replace_logos"}
                      onChange={() => setTeeReferenceMode("replace_logos")}
                    />
                    <span>
                      <span className="block text-zinc-200">
                        Descartar logos do mockup e aplicar a logo da referência
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        Maioria dos casos: o mockup traz pose + cores, mas logos de outro cliente.
                        A logo enviada vai no peito esquerdo e grande no centro das costas.
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="teeReferenceMode"
                      className="mt-1"
                      checked={teeReferenceMode === "mockup_ready"}
                      onChange={() => setTeeReferenceMode("mockup_ready")}
                    />
                    <span>
                      <span className="block text-zinc-200">Mockup 3D já está correto</span>
                      <span className="mt-0.5 block text-xs text-zinc-500">
                        Mantém a arte do mockup. Só aplica o fundo da gola e a logo da estamparia.
                      </span>
                    </span>
                  </label>
                </div>
              </fieldset>
            ) : null}
            {!isNormalShirt ? (
              <>
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-zinc-300">Clube / time</span>
                  <input
                    className="input-dark"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex.: Chelsea FC"
                  />
                  <p className="text-xs text-zinc-500">
                    Exibido nas costas do mockup 3D, na parte superior, acima do número,
                    quando preenchido.
                  </p>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-zinc-300">Nome do jogador</span>
                  <input
                    className="input-dark"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value.slice(0, 40))}
                    placeholder="Ex.: Silva"
                  />
                  <p className="text-xs text-zinc-500">
                    Exibido nas costas, abaixo do número, quando preenchido.
                  </p>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-zinc-300">Número do jogador</span>
                  <input
                    className="input-dark max-w-[8rem]"
                    value={playerNumber}
                    onChange={(e) =>
                      setPlayerNumber(e.target.value.replace(/[^\d]/g, "").slice(0, 2))
                    }
                    placeholder="Ex.: 10"
                    inputMode="numeric"
                  />
                  <p className="text-xs text-zinc-500">
                    Nas costas do mockup 3D. Também na perna direita da bermuda (próximo ao
                    joelho), quando preenchido. A perna esquerda sempre exibe a logo.
                  </p>
                </label>
              </>
            ) : (
              <p className="text-sm text-zinc-500">
                {teeReferenceMode === "mockup_ready"
                  ? "Com mockup já correto, time/jogador/número não se aplicam — a arte do mockup é preservada."
                  : "Envie a logo do cliente na aba Referência. O mockup 3D só define pose e padrão; logos antigas do mockup serão descartadas."}
              </p>
            )}
          </div>
          {!HIDE_LEGACY_COMPOSITE_FIELDS ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">Brief textual</h2>
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">Observações para produção</span>
                <textarea
                  className="input-dark min-h-[160px] resize-y"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    isNormalShirt
                      ? "Textos da arte, restrições de cor, área de impressão, etc."
                      : "Patrocinadores obrigatórios, restrições de cor, referências de clubes, etc."
                  }
                />
              </label>
              <p className="text-xs text-zinc-500">
                Use estes campos para registrar o contexto do pedido nesta sessão.
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "elementos" ? (
        <section className="card-surface space-y-6 rounded-2xl p-6 md:p-8">
          <h2 className="text-lg font-semibold text-white">
            {isNormalShirt ? "Arte / estampa (referência)" : "Arte / brasão do time (referência)"}
          </h2>
          <p className="text-sm text-zinc-400">
            {HIDE_LEGACY_COMPOSITE_FIELDS ? (
              isNormalShirt ? (
                teeReferenceMode === "mockup_ready" ? (
                  <>
                    A referência pode ser a própria arte do pedido. Com{" "}
                    <strong className="text-zinc-200">mockup já correto</strong>, a arte do mockup 3D
                    é preservada — o motor só aplica fundo e logo da estamparia.
                  </>
                ) : (
                  <>
                    Envie a <strong className="text-zinc-200">logo do cliente</strong> (ex.: brasão
                    circular). O mockup 3D serve só de pose e padrão — logos antigas (ex.: RUN de
                    QUEBRADA) serão descartadas. A logo vai no peito esquerdo e grande no centro das
                    costas.
                  </>
                )
              ) : (
                <>
                  Envie o brasão ou arte do time — ela entra automaticamente na{" "}
                  <strong className="text-zinc-200">frente</strong> do uniforme (60×78 cm). Não envie
                  foto de camisa montada.
                </>
              )
            ) : (
              <>
                Envie o brasão ou arte do time e escolha onde ela entra:{" "}
                <strong className="text-zinc-200">frente</strong>,{" "}
                <strong className="text-zinc-200">costas</strong> ou{" "}
                <strong className="text-zinc-200">ambos</strong> (60×78 cm cada). Não envie foto de
                camisa montada — descreva o padrão em texto na aba IA.
              </>
            )}
          </p>
          <input
            ref={referenceInputRef}
            type="file"
            className="sr-only"
            accept=".png,.jpg,.jpeg,.svg,.pdf,image/png,image/jpeg,image/svg+xml,application/pdf"
            multiple
            onChange={(e) => {
              addReferenceFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div
            className={`rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${
              referenceDropActive
                ? "cursor-copy border-accent-400 bg-accent-600/10"
                : "cursor-pointer border-white/20 bg-surface-950/50 hover:border-white/35"
            }`}
            role="button"
            tabIndex={0}
            aria-label="Selecionar ou soltar arquivos de referência"
            onClick={() => referenceInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                referenceInputRef.current?.click();
              }
            }}
            onDragEnter={(e) => {
              e.preventDefault();
              e.stopPropagation();
              referenceDragDepth.current += 1;
              setReferenceDropActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              referenceDragDepth.current -= 1;
              if (referenceDragDepth.current <= 0) {
                referenceDragDepth.current = 0;
                setReferenceDropActive(false);
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              referenceDragDepth.current = 0;
              setReferenceDropActive(false);
              addReferenceFiles(e.dataTransfer.files);
            }}
          >
            <Upload className="mx-auto h-10 w-10 text-zinc-500" aria-hidden />
            <p className="mt-3 text-sm font-medium text-zinc-300">
              Arraste arquivos aqui ou clique para escolher
            </p>
            <p className="mt-1 text-xs text-zinc-500">PNG, JPG, SVG ou PDF — até 10 MB</p>
          </div>
          {referenceFiles.length > 0 ? (
            <ul className="space-y-2">
              {referenceFiles.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-surface-950/50 px-3 py-2"
                >
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-800">
                    {item.previewUrl ? (
                      <Image
                        src={item.previewUrl}
                        alt=""
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        <FileText className="h-5 w-5 text-zinc-400" aria-hidden />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-200">{item.name}</p>
                    <p className="text-xs text-zinc-500">
                      {item.file ? formatFileSize(item.size) : "Já neste pedido"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeReferenceFile(item.id);
                    }}
                    className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                    aria-label={`Remover ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {!HIDE_LEGACY_COMPOSITE_FIELDS && (
            <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-300">
                Onde aplicar a referência
              </legend>
              <p className="text-xs text-zinc-500">
                Define em quais retângulos a arte preenchida vai entrar. Nos painéis sem referência, o
                sistema usa número/frases (costas) ou arte derivada (mangas).
              </p>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    ["frente", "Somente frente"],
                    ["costas", "Somente costas"],
                    ["ambos", "Frente e costas"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="referencePlacement"
                      checked={referencePlacement === value}
                      onChange={() => setReferencePlacement(value)}
                      className="border-white/20 bg-surface-800"
                    />
                    <span className="text-zinc-200">{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {!HIDE_LEGACY_COMPOSITE_FIELDS && (
            <div className="space-y-4 border-t border-white/10 pt-6">
              <h3 className="text-base font-semibold text-white">Logo / estampa da marca</h3>
              <p className="text-sm text-zinc-400">
                Na V1 (mockup 3D + gabarito), a logo da estamparia é{" "}
                <strong className="text-zinc-200">fixa no servidor</strong> (GAD Sport). Upload
                opcional — só usado no fluxo legado.
              </p>
              <input
                ref={printShopLogoInputRef}
                type="file"
                className="sr-only"
                accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setPrintShopLogoFile(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => printShopLogoInputRef.current?.click()}
                className="rounded-xl border border-dashed border-white/20 bg-surface-950/50 px-4 py-3 text-sm text-zinc-300 transition hover:border-white/35 hover:text-zinc-100"
              >
                {printShopLogo ? "Trocar logo (legado)" : "Enviar logo (opcional / legado)"}
              </button>
              {printShopLogo ? (
                <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-surface-950/50 px-3 py-2">
                  <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-800">
                    {printShopLogo.previewUrl ? (
                      <Image
                        src={printShopLogo.previewUrl}
                        alt=""
                        fill
                        unoptimized
                        className="object-contain p-1"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center">
                        <FileText className="h-5 w-5 text-zinc-400" aria-hidden />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-200">
                      {printShopLogo.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {printShopLogo.file ? formatFileSize(printShopLogo.size) : "Já neste pedido"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={removePrintShopLogo}
                    className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                    aria-label="Remover logo da marca"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <p className="text-xs text-zinc-500">
                  V1 usa a logo fixa do servidor. Upload só se for testar o fluxo legado.
                </p>
              )}
            </div>
          )}

          <div className="space-y-4 border-t border-white/10 pt-6">
            <h3 className="text-base font-semibold text-white">
              Mockup 3D base{" "}
              {extraAssetLayers.length === 0 ? <span className="text-accent-400">*</span> : null}
            </h3>
            <p className="text-sm text-zinc-400">
              {isNormalShirt
                ? teeReferenceMode === "mockup_ready"
                  ? "Mockup 3D já final (frente e costas). O motor mantém a arte, troca o fundo e aplica a logo da estamparia."
                  : "Mockup 3D de camisa normal (pose + padrão). Logos/textos do mockup serão descartados; a logo da referência entra no peito e nas costas."
                : `Boneco/manequim com pose e iluminação. O motor aplica a referência sobre esta base e monta a matriz 2D à direita numa única imagem${
                    catalogCompositeVersion === "v2"
                      ? " (retângulos 60×80 / mangas 25×55)."
                      : " (gabarito técnico)."
                  }`}
            </p>
            <input
              ref={mockup3dInputRef}
              type="file"
              className="sr-only"
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setMockup3dFile(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => mockup3dInputRef.current?.click()}
              className="rounded-xl border border-dashed border-white/20 bg-surface-950/50 px-4 py-3 text-sm text-zinc-300 transition hover:border-white/35 hover:text-zinc-100"
            >
              {mockup3d ? "Trocar mockup 3D" : "Enviar mockup 3D"}
            </button>
            {mockup3d ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-surface-950/50 px-3 py-2">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-surface-800">
                  {mockup3d.previewUrl ? (
                    <Image
                      src={mockup3d.previewUrl}
                      alt=""
                      fill
                      unoptimized
                      className="object-contain p-1"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <FileText className="h-5 w-5 text-zinc-400" aria-hidden />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-zinc-200">{mockup3d.name}</p>
                  <p className="text-xs text-zinc-500">
                    {mockup3d.file ? formatFileSize(mockup3d.size) : "Já neste pedido"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={removeMockup3d}
                  className="rounded-lg p-2 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                  aria-label="Remover mockup 3D"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <p className="text-xs text-zinc-500">
                PNG, JPG ou WEBP — até 10 MB.
                {extraAssetLayers.length > 0
                  ? " Opcional quando há patrocinador/mascote: o editor usa uma guia canônica."
                  : " Obrigatório no modo composto (mockup + gabarito), salvo se enviar extras no mockup."}
              </p>
            )}
          </div>
          {ENABLE_MOCKUP_EXTRA_ASSETS ? (
            <ExtraAssetMockupEditor
              layers={extraAssetLayers}
              onChange={setExtraAssetLayers}
              mockupPreviewUrl={mockup3d?.previewUrl ?? null}
              productType={productType}
              disabled={busy}
            />
          ) : null}
        </section>
      ) : null}

      {tab === "molde" ? (
        <section className="card-surface space-y-6 rounded-2xl p-6 md:p-8">
          <h2 className="text-lg font-semibold text-white">Molde sublimação (2D)</h2>
          {!HIDE_LEGACY_COMPOSITE_FIELDS && (
            <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-300">Tipo de produção</legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="productionMode"
                    checked={productionMode === "sublimation_total"}
                    onChange={() => setProductionMode("sublimation_total")}
                  />
                  <span className="text-zinc-200">Sublimação total (matriz + mockup)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="productionMode"
                    checked={productionMode === "chest_print"}
                    onChange={() => setProductionMode("chest_print")}
                  />
                  <span className="text-zinc-200">Estampa no peito (arte + mockup, sem matriz)</span>
                </label>
              </div>
            </fieldset>
          )}
          {productionMode === "sublimation_total" ? (
          <>
          {!HIDE_LEGACY_COMPOSITE_FIELDS && (
            <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-300">
                Versão do composto (mockup 3D + matriz 2D)
              </legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="catalogCompositeVersion"
                    checked={catalogCompositeVersion === "v2"}
                    onChange={() => setCatalogCompositeVersion("v2")}
                  />
                  <span className="text-zinc-200">
                    V2 — retângulos (frente/costas 60×80, mangas 25×55 verticais)
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="catalogCompositeVersion"
                    checked={catalogCompositeVersion === "v1"}
                    onChange={() => setCatalogCompositeVersion("v1")}
                  />
                  <span className="text-zinc-200">V1 — gabarito técnico (validado)</span>
                </label>
              </div>
              <p className="text-xs text-zinc-500">
                {catalogCompositeVersion === "v2"
                  ? "V2: mesma composição E/D da V1, mas a matriz 2D usa retângulos. Logo da estamparia só no mockup 3D; retângulos ficam sem logo para aplicação manual."
                  : "V1: preenche o gabarito técnico fixo e aplica a logo do servidor."}
              </p>
            </fieldset>
          )}
          <p className="text-sm text-zinc-400">
            Escolha quais painéis entram na matriz de impressão. Isso é independente de onde a
            referência é aplicada (aba Referência).
          </p>
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-zinc-300">Painéis na matriz</legend>
            <p className="text-xs text-zinc-500">
              Inclua ou exclua painéis do PDF/PNG de produção. Mantenha pelo menos um.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {MOLD_PANEL_KEYS.map((key) => {
                const selected = moldPanels[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="checkbox"
                    aria-checked={selected}
                    onClick={() => toggleMoldPanel(key)}
                    className={`relative rounded-xl border px-4 py-6 text-center text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-400 ${
                      selected
                        ? "border-accent-500/50 bg-accent-600/10 text-zinc-100"
                        : "border-white/10 bg-surface-950/40 text-zinc-400 hover:border-white/20 hover:text-zinc-200"
                    }`}
                  >
                    {selected ? (
                      <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent-600 text-white">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                      </span>
                    ) : null}
                    {MOLD_PANEL_LABELS[key]}
                    <span className="mt-2 block text-[10px] font-normal uppercase tracking-wider text-zinc-500">
                      {selected ? "incluído" : "clique para incluir"}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          </>
          ) : (
            <p className="text-sm text-zinc-500">
              Modo estampa no peito: gera arte PNG e mockup 2D. Não inclui matriz de sublimação.
            </p>
          )}
        </section>
      ) : null}

      {tab === "ia" ? (
        <div className="grid gap-8 lg:grid-cols-2">
          <section className="card-surface space-y-5 rounded-2xl p-6 md:p-8">
            <h2 className="text-lg font-semibold text-white">
              {HIDE_LEGACY_COMPOSITE_FIELDS ? "Parâmetros de geração" : "Prompt e parâmetros"}
            </h2>
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">Prompt principal</span>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={5}
                  className="input-dark min-h-[120px] resize-y"
                  placeholder={
                    referenceFiles.length > 0
                      ? "Ex.: Gere uma camisa utilizando a referência"
                      : "Descreva a estampa, cores, textos e o clima que imagina…"
                  }
                />
                  {referenceFiles.length > 0 ? (
                  <p className="text-xs text-accent-400/90">
                    Referência aplicada em:{" "}
                    <strong className="text-zinc-200">
                      {referencePlacement === "ambos"
                        ? "frente e costas"
                        : referencePlacement === "costas"
                          ? "somente costas"
                          : "somente frente"}
                    </strong>
                    . Demais painéis seguem fallback (número / mangas).
                  </p>
                ) : null}
              </label>
            )}
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">Layout da arte</span>
                <select
                  value={artLayout}
                  onChange={(e) =>
                    setArtLayout(e.target.value as "crest_centered" | "all_over_pattern")
                  }
                  className="input-dark cursor-pointer"
                >
                  <option value="crest_centered" className="bg-surface-900">
                    Centralizado (brasão / crest)
                  </option>
                  <option value="all_over_pattern" className="bg-surface-900">
                    Padrão all-over (dinâmico)
                  </option>
                </select>
                <p className="text-xs text-zinc-500">
                  All-over preenche a frente e continua a linguagem visual nas mangas. Costas ficam
                  limpas para o número.
                </p>
              </label>
            )}
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">Nome do time</span>
                <select
                  value={teamNamePlacement}
                  onChange={(e) =>
                    setTeamNamePlacement(e.target.value as "front" | "back" | "both")
                  }
                  className="input-dark cursor-pointer"
                >
                  <option value="back" className="bg-surface-900">
                    Só nas costas (acima do número)
                  </option>
                  <option value="front" className="bg-surface-900">
                    Só na frente (diafragma, grande)
                  </option>
                  <option value="both" className="bg-surface-900">
                    Frente e costas
                  </option>
                </select>
                <p className="text-xs text-zinc-500">
                  Na frente o nome fica grande e horizontal na altura do estômago/diafragma. Sempre
                  tipografia reta — nunca em curva.
                </p>
              </label>
            )}
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">Descrição do padrão</span>
                <textarea
                  value={patternBrief}
                  onChange={(e) => setPatternBrief(e.target.value)}
                  rows={3}
                  className="input-dark min-h-[80px] resize-y"
                  placeholder="Ex.: faixas diagonais irregulares verde escuro e amarelo sobre fundo branco, estilo brush stroke esportivo"
                />
                <p className="text-xs text-zinc-500">
                  Não envie foto de camisa montada. Descreva cores, ângulo e tipo de faixa/padrão.
                </p>
              </label>
            )}
            <div
              className={
                HIDE_LEGACY_COMPOSITE_FIELDS ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"
              }
            >
              {!HIDE_LEGACY_COMPOSITE_FIELDS && (
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-zinc-300">Estilo</span>
                  <select
                    value={style}
                    onChange={(e) =>
                      setStyle(e.target.value as (typeof ESTILOS)[number]["value"])
                    }
                    className="input-dark cursor-pointer"
                  >
                    {ESTILOS.map((s) => (
                      <option key={s.value} value={s.value} className="bg-surface-900">
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="block space-y-2">
                <span className="text-sm font-medium text-zinc-300">
                  Tipo de gola <span className="text-accent-400">*</span>
                </span>
                <select
                  value={shirtModel}
                  onChange={(e) => setShirtModel(e.target.value as GolaValue)}
                  className="input-dark cursor-pointer"
                  required
                >
                  {GOLAS.map((s) => (
                    <option key={s.value} value={s.value} className="bg-surface-900">
                      {s.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-zinc-500">
                  Obrigatório. Aplica-se somente ao mockup 3D (não altera a matriz 2D).
                </p>
              </label>
            </div>
            <fieldset className="space-y-3 rounded-xl border border-white/10 bg-surface-950/40 p-4">
              <legend className="px-1 text-sm font-medium text-zinc-300">Cores</legend>
              <div className="flex flex-col gap-3">
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="colorMode"
                    className="mt-1"
                    checked={colorMode === "keep_reference"}
                    onChange={() => setColorMode("keep_reference")}
                  />
                  <span>
                    <span className="block text-zinc-200">Manter cores da referência / mockup</span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      A IA preserva as cores das imagens enviadas (não usa paleta residual).
                    </span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="colorMode"
                    className="mt-1"
                    checked={colorMode === "apply_palette"}
                    onChange={() => setColorMode("apply_palette")}
                  />
                  <span>
                    <span className="block text-zinc-200">Trocar para paleta</span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      Recolore o tecido/padrão com primária e secundária abaixo.
                    </span>
                  </span>
                </label>
              </div>
              {colorMode === "apply_palette" ? (
                <div className="relative z-10 grid gap-4 overflow-visible pt-2 sm:grid-cols-2">
                  {(["primaria", "secundaria"] as const).map((key) => (
                    <ColorSwatchField
                      key={key}
                      label={key === "primaria" ? "Primária" : "Secundária"}
                      value={palette[key]}
                      compact
                      onChange={(hex) => {
                        setPalette((p) => {
                          const next = { ...p, [key]: hex, destaque: "" };
                          saveBrandPalette(next);
                          return next;
                        });
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </fieldset>
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <fieldset className="relative z-10 space-y-3 overflow-visible rounded-xl border border-white/10 bg-surface-950/40 p-4">
                <legend className="px-1 text-sm font-medium text-zinc-300">Paleta da marca (legado)</legend>
                <p className="text-xs text-zinc-500">
                  Controles legados — preferir o bloco Cores acima.
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  {(["primaria", "secundaria", "destaque"] as const).map((key) => (
                    <ColorSwatchField
                      key={key}
                      label={key}
                      value={palette[key]}
                      compact
                      allowEmpty={key === "destaque"}
                      onChange={(hex) => {
                        setPalette((p) => {
                          const next = { ...p, [key]: hex };
                          saveBrandPalette(next);
                          return next;
                        });
                      }}
                    />
                  ))}
                </div>
              </fieldset>
            )}
            {!HIDE_LEGACY_COMPOSITE_FIELDS && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
                <input
                  type="checkbox"
                  checked={moldOnly}
                  onChange={(e) => setMoldOnly(e.target.checked)}
                  className="mt-1 rounded border-white/20 bg-surface-800"
                />
                <span className="text-sm text-zinc-300">
                  {referenceFiles.length > 0 ? (
                    <>
                      <strong className="text-emerald-300">Só composição local</strong> — cola a
                      referência nos retângulos, sem motor de imagem.{" "}
                      <strong className="text-amber-300">Desmarcado (padrão)</strong> envia a
                      referência + prompt ao motor de imagem.
                    </>
                  ) : (
                    <>
                      <strong className="text-emerald-300">Só molde esportivo 2D</strong> — matriz
                      local, sem motor de imagem.{" "}
                      <strong className="text-amber-300">
                        Desmarque para gerar a textura com o motor de imagem.
                      </strong>
                    </>
                  )}
                </span>
              </label>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={askGerar}
              className="btn-primary w-full py-3 text-base"
            >
              {busy ? "Gerando…" : generation?.status === "failed" ? "Tentar novamente" : "GERAR ARTES"}
            </button>
          </section>

          <section className="card-surface space-y-5 rounded-2xl p-6 md:p-8">
            <h2 className="text-lg font-semibold text-white">Resultado</h2>
            {busy && (!generation || generation.status === "processing") ? (
              <GenerationResultLoader clubName={clientName.trim() || undefined} />
            ) : !generation ? (
              <p className="text-sm leading-relaxed text-zinc-500">
                Sublimação total: envie referência + mockup 3D.{" "}
                {catalogCompositeVersion === "v2" ? (
                  <>
                    V2 = <strong className="text-zinc-300">uma imagem</strong> (mockup 3D com logo +
                    retângulos 60×80 / mangas 25×55 sem logo).
                  </>
                ) : (
                  <>
                    V1 = <strong className="text-zinc-300">uma imagem</strong> (mockup 3D + matriz no
                    gabarito). Logo e gabarito fixos no servidor.
                  </>
                )}
              </p>
            ) : (
              <>
                <p className="text-xs text-zinc-500">
                  Status:{" "}
                  <span className="font-semibold text-zinc-200">{generation.status}</span>
                  {busy ? (
                    <span className="ml-2 text-zinc-500">(processando…)</span>
                  ) : null}
                </p>
                {generation.status === "failed" ? (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100/90">
                    A geração não foi concluída. Briefing e arquivos enviados foram mantidos.
                    Recarregue os créditos do motor de imagens, se for o caso, e use{" "}
                    <strong className="font-semibold">Tentar novamente</strong> — o mesmo pedido
                    será reprocessado, sem criar outro. As imagens já neste pedido (referência,
                    mockup e patrocinadores) são reaproveitadas. Só anexe de novo se quiser
                    substituir.
                  </p>
                ) : null}
                {ideogramWarning ? (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100/90">
                    {ideogramWarning}
                  </p>
                ) : null}
                {generation.enrichedPrompt || generation.ideogramPrompt ? (() => {
                  const { audit, visualPrompt } = generation.enrichedPrompt
                    ? splitEnrichedPrompt(generation.enrichedPrompt)
                    : { audit: "", visualPrompt: null };
                  const exactPrompt = generation.ideogramPrompt ?? visualPrompt;
                  return (
                    <div className="space-y-3">
                      <details className="rounded-xl border border-white/10 bg-surface-950/50 p-4 text-sm">
                        <summary className="cursor-pointer font-medium text-zinc-200">
                          Registro técnico (EstampaFlow)
                        </summary>
                        <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-zinc-400">
                          {audit}
                        </pre>
                      </details>
                      {exactPrompt ? (
                        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm">
                          <p className="font-medium text-amber-200/90">
                            Texto exato enviado ao motor de imagem
                          </p>
                          <p className="mt-2 text-xs text-zinc-500">
                            O campo acima é o seu brief; abaixo é o payload byte a byte da API (sem
                            alteração depois de gerar).
                          </p>
                          <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-zinc-300">
                            {exactPrompt}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  );
                })() : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  {artUrl && !matrizUrl ? (
                    <div className="space-y-2 sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400/90">
                        {generation.outputMode === "catalog_composite_tee_v2"
                          ? "Resultado camisa normal — mockup 3D + retângulos (imagem única)"
                          : generation.outputMode === "catalog_composite_v2" ||
                              (!generation.outputMode && catalogCompositeVersion === "v2")
                            ? "Resultado V2 — mockup 3D + retângulos (imagem única)"
                            : "Resultado V1 — mockup 3D + gabarito (imagem única)"}
                      </p>
                      <div className="overflow-hidden rounded-xl border border-emerald-500/30 bg-black">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={artUrl}
                          alt="Catálogo composto mockup 3D e matriz 2D"
                          className="h-auto w-full"
                        />
                      </div>
                    </div>
                  ) : null}
                  {matrizUrl ? (
                    <div className="space-y-2 sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        Folha após pipeline (matriz)
                      </p>
                      <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={matrizUrl}
                          alt="Folha gerada pelo motor de imagem"
                          className="h-auto w-full"
                        />
                      </div>
                    </div>
                  ) : null}
                  {generation.matrizPngPath &&
                  (generation.status === "completed" || generation.status === "approved") ? (
                    <FourPanelPreview
                      generationId={generation.id}
                      token={getAuthToken() ?? ""}
                    />
                  ) : null}
                  {/* Mockup desativado na V2
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      Mockup apresentação
                    </p>
                    ...
                  </div>
                  */}
                </div>
                <div className="flex flex-wrap gap-2">
                  {generation.status === "completed" || generation.status === "approved" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={askNovaVersao}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-60"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden />
                      Nova versão
                    </button>
                  ) : null}
                  {generation.status === "completed" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={aprovar}
                      className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                    >
                      Aprovar arte
                    </button>
                  ) : null}
                  {generation.status === "approved" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={baixarZip}
                      className="rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-60"
                    >
                      Baixar pacote completo
                    </button>
                  ) : null}
                  {generation.status === "completed" || generation.status === "approved" ? (
                    <p className="basis-full text-xs leading-relaxed text-zinc-500">
                      {generation.status === "approved"
                        ? "Perdeu o download ou recarregou a página? Veja as prévias e baixe de novo em "
                        : "Quer ver esta e outras artes depois? Abra o "}
                      <Link
                        href="/historico"
                        className="font-medium text-accent-400 hover:text-accent-300"
                      >
                        Histórico de artes
                      </Link>
                      .
                    </p>
                  ) : null}
                </div>
              </>
            )}
          </section>
        </div>
      ) : null}
      {confirmAction ? (
        <ConfirmActionModal
          title={
            confirmAction === "generate"
              ? "Gerar artes agora?"
              : generation?.status === "failed"
                ? "Tentar novamente?"
                : "Gerar uma nova versão?"
          }
          description={
            confirmAction === "generate"
              ? extraAssetLayers.length > 0
                ? "Esta operação consome duas chamadas do motor de imagens: uma para o catálogo e outra para aplicar os extras só no mockup 3D. Confirma?"
                : "Esta operação consome créditos do motor de imagens. Confirma que deseja gerar as artes com os dados preenchidos?"
              : generation?.status === "failed"
                ? extraAssetLayers.length > 0
                  ? "Se o catálogo base já foi gerado, só a aplicação dos extras será cobrada de novo. O mesmo pedido será reprocessado, sem criar outro registro. Confirma?"
                  : "O mesmo pedido será reprocessado (mesmo ID), sem criar outro registro. Briefing e referências já enviadas serão reaproveitados, salvo se você tiver anexado arquivos novos. Isso consome créditos do motor de imagens. Confirma?"
                : extraAssetLayers.length > 0
                  ? "Uma nova versão usa o mesmo briefing, referências e extras. São duas chamadas do motor. Confirma?"
                  : "Uma nova versão usa o mesmo briefing e as mesmas referências. Confirma que deseja gerar de novo? Isso consome créditos do motor de imagens."
          }
          confirmLabel={
            confirmAction === "generate"
              ? "Sim, gerar artes"
              : generation?.status === "failed"
                ? "Sim, tentar novamente"
                : "Sim, gerar nova versão"
          }
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            const action = confirmAction;
            setConfirmAction(null);
            if (action === "generate") void gerar();
            else void retryFailed();
          }}
        />
      ) : null}
    </div>
  );
}

function ConfirmActionModal({
  title,
  description,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center">
      <button type="button" className="absolute inset-0" aria-label="Cancelar" onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-action-title"
        className="relative z-10 w-full max-w-lg rounded-2xl border border-white/10 bg-surface-900 p-6 shadow-2xl"
      >
        <h2 id="confirm-action-title" className="text-lg font-semibold text-white">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-400">{description}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-white/5"
          >
            Cancelar
          </button>
          <button type="button" onClick={onConfirm} className="btn-primary px-4 py-2.5 text-sm">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
