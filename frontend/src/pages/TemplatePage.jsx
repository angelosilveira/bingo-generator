import { useState, useEffect } from "react";
import { Save, RefreshCw, Code2, CheckCircle, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import Layout from "../components/Layout";
import { mensagemDeErro } from "../hooks/useConferencia";
import { apagarTemplate, buscarTemplate, salvarTemplate } from "../services/cartelas";
import { montarExemplo } from "../services/impressao";
import { TEMPLATE_PADRAO, templateCompleto } from "../utils/cartelaHtml";

const EXEMPLO = {
  premio: 'Smart TV 55" Samsung',
  data: "2027-01-17",
  horario: "19:00",
  local: "Clube Recreativo Central",
  valorCartela: "R$ 10,00",
};

export default function TemplatePage() {
  const [html, setHtml] = useState(TEMPLATE_PADRAO);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [previewHtml, setPreviewHtml] = useState("");
  const [tab, setTab] = useState("editor");

  useEffect(() => {
    buscarTemplate()
      .then((salvo) => salvo && setHtml(salvo))
      .catch((err) => toast.error(mensagemDeErro(err)))
      .finally(() => setLoading(false));
  }, []);

  const loadPreview = (templateHtml) => setPreviewHtml(montarExemplo(EXEMPLO, templateHtml));

  useEffect(() => {
    if (tab === "preview") loadPreview(html);
  }, [tab]);

  const handleSave = async () => {
    if (!templateCompleto(html)) {
      toast.error("O template precisa ter {{NUMERO}} e {{TABELA}}.");
      return;
    }
    setSaving(true);
    try {
      await salvarTemplate(html);
      setSaved(true);
      toast.success("Template salvo!");
      setTimeout(() => setSaved(false), 3000);
      if (tab === "preview") loadPreview(html);
    } catch (err) {
      toast.error(mensagemDeErro(err));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("Restaurar o template padrão? O template salvo será apagado."))
      return;
    try {
      await apagarTemplate();
    } catch (err) {
      toast.error(mensagemDeErro(err));
      return;
    }
    setHtml(TEMPLATE_PADRAO);
    toast.success("Template restaurado.");
    if (tab === "preview") loadPreview(TEMPLATE_PADRAO);
  };

  const copyVar = (v) =>
    navigator.clipboard.writeText(v).then(() => toast.success(`${v} copiado!`));

  return (
    <Layout>
      <div className="flex-1 flex flex-col min-h-0">
        <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black text-gray-800 flex items-center gap-2">
              <Code2 size={20} className="text-[#0D1F3C]" /> Editor de Template
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Edite o HTML/CSS. Use{" "}
              <code className="bg-gray-100 px-1 rounded text-xs">
                {"{{IMAGEM_PREMIO}}"}
              </code>{" "}
              para a foto do prêmio.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-red-600 px-3 py-2 rounded-lg hover:bg-red-50 transition-colors"
            >
              <Trash2 size={14} /> Restaurar padrão
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-2 bg-[#0D1F3C] hover:bg-[#162E58] text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
            >
              {saved ? <CheckCircle size={15} /> : <Save size={15} />}
              {saved ? "Salvo!" : saving ? "Salvando…" : "Salvar template"}
            </button>
          </div>
        </div>

        <div className="bg-white border-b border-gray-200 px-6 flex gap-1 items-center">
          {[
            { key: "editor", label: "📝 Editor HTML/CSS" },
            { key: "preview", label: "👁 Preview A4" },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                tab === t.key
                  ? "border-[#0D1F3C] text-[#0D1F3C]"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.label}
            </button>
          ))}
          {tab === "preview" && (
            <button
              onClick={() => loadPreview(html)}
              className="ml-auto flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#0D1F3C] py-2 transition-colors disabled:opacity-50"
            >
              <RefreshCw
                size={12}
              />
              Novos números
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-full text-gray-400">
              Carregando…
            </div>
          ) : tab === "editor" ? (
            <textarea
              value={html}
              onChange={(e) => setHtml(e.target.value)}
              spellCheck={false}
              className="w-full h-full resize-none font-mono text-sm p-5 bg-gray-950 text-green-400 focus:outline-none"
              style={{ minHeight: "calc(100vh - 160px)" }}
            />
          ) : (
            <div
              className="flex items-start justify-center bg-gray-300 overflow-auto p-8"
              style={{ minHeight: "calc(100vh - 160px)" }}
            >
              <div className="shadow-2xl relative" style={{ width: 794 }}>
                {previewHtml && (
                  <iframe
                    key={previewHtml.length}
                    srcDoc={previewHtml}
                    title="Preview A4"
                    sandbox="allow-same-origin"
                    style={{
                      width: 794,
                      height: 1123,
                      border: "none",
                      display: "block",
                      background: "#0a0a0a",
                    }}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {tab === "editor" && (
          <div className="bg-gray-900 border-t border-gray-700 px-5 py-2.5 flex gap-3 flex-wrap items-center">
            <span className="text-xs text-gray-500 shrink-0">Variáveis:</span>
            {[
              "{{NUMERO}}",
              "{{PREMIO}}",
              "{{DATA}}",
              "{{HORARIO}}",
              "{{LOCAL}}",
              "{{VALOR}}",
              "{{IMAGEM_PREMIO}}",
              "{{TABELA}}",
            ].map((v) => (
              <code
                key={v}
                onClick={() => copyVar(v)}
                className="text-xs text-yellow-300 font-mono cursor-pointer hover:text-white hover:bg-yellow-700 px-1.5 py-0.5 rounded transition-colors select-none"
              >
                {v}
              </code>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
