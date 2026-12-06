import React, { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCcw, FileDown, Mail, Copy } from 'lucide-react';
import { jsPDF } from 'jspdf';

interface Props {
  children?: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  componentStack: string;
  feedback: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    componentStack: '',
    feedback: ''
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Erro React Capturado (Global):', error, errorInfo);
    this.setState({ componentStack: errorInfo.componentStack || '' });
  }

  private getErrorDetails(): string {
    return [
      this.state.error?.stack || this.state.error?.message || 'Erro desconhecido.',
      this.state.componentStack ? `\nComponent Stack:${this.state.componentStack}` : ''
    ].join('\n');
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null, componentStack: '', feedback: '' });
    window.location.reload();
  };

  private handleExportPdf = (): string | null => {
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const filename = `Relatorio_Erro_AgroGB_Desktop_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}.pdf`;

      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const margin = 40;
      const maxWidth = 515;
      let y = 48;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(185, 28, 28);
      doc.text('Relatorio de Erro - AgroGB Desktop', margin, y);
      y += 22;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(`Data/Hora: ${now.toLocaleString('pt-BR')}`, margin, y);
      y += 14;
      doc.text(`Rota/URL: ${window.location.href}`, margin, y);
      y += 14;
      doc.text(`Ambiente: ${navigator.userAgent.slice(0, 95)}`, margin, y);
      y += 22;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text('Mensagem do Erro:', margin, y);
      y += 16;

      doc.setFont('courier', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(153, 27, 27);
      const msgLines = doc.splitTextToSize(this.state.error?.message || 'Erro desconhecido.', maxWidth);
      doc.text(msgLines, margin, y);
      y += msgLines.length * 13 + 16;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text('Arquivo / Stack Trace:', margin, y);
      y += 16;

      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const stackLines = doc.splitTextToSize(this.getErrorDetails(), maxWidth);
      for (const line of stackLines) {
        if (y > 790) {
          doc.addPage();
          y = 48;
        }
        doc.text(line, margin, y);
        y += 11;
      }

      doc.save(filename);
      this.setState({ feedback: `PDF salvo: ${filename}` });
      return filename;
    } catch (pdfErr) {
      console.error('Erro ao gerar PDF:', pdfErr);
      window.print();
      return null;
    }
  };

  private handleSendEmail = () => {
    const filename = this.handleExportPdf();
    const subject = encodeURIComponent(`Relatório de Erro AgroGB Desktop - ${this.state.error?.message || 'Falha'}`);
    const body = encodeURIComponent(
      `Olá equipe AgroGB,\n\nOcorreu um erro no AgroGB Desktop.\n` +
      (filename ? `O relatório em PDF foi salvo como: ${filename} (anexe este arquivo neste e-mail).\n\n` : '\n') +
      `Erro: ${this.state.error?.message || 'Erro desconhecido'}\n` +
      `Rota: ${window.location.href}\n` +
      `Data: ${new Date().toLocaleString('pt-BR')}\n\n` +
      `Stack:\n${this.getErrorDetails().slice(0, 1500)}`
    );
    window.location.href = `mailto:suporte@agrogb.com.br?subject=${subject}&body=${body}`;
  };

  private handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(this.getErrorDetails());
      this.setState({ feedback: 'Detalhes do erro copiados para a área de transferência.' });
    } catch {
      this.setState({ feedback: 'Não foi possível copiar automaticamente.' });
    }
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback;
      const errorDetails = this.getErrorDetails();

      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-8 bg-[#0D1711] text-white">
          <AlertTriangle className="w-16 h-16 text-red-500 mb-6" />
          <h1 className="text-3xl font-black mb-2 text-center">Ops! Algo deu errado.</h1>
          <p className="text-gray-400 text-center max-w-lg mb-6">
            Encontramos um erro inesperado ao renderizar esta interface.
            Abaixo está o detalhe técnico do erro ocorrido:
          </p>
          <div className="glass p-4 rounded-xl border border-red-500/20 bg-red-500/5 mb-6 w-full max-w-3xl max-h-72 overflow-auto text-left">
            <p className="text-red-400 font-mono text-sm font-bold break-words mb-2">
              {this.state.error?.message || 'Erro desconhecido.'}
            </p>
            <pre className="text-red-300/80 font-mono text-xs whitespace-pre-wrap break-words">
              {errorDetails}
            </pre>
          </div>
          {this.state.feedback && (
            <p className="text-emerald-400 text-sm font-medium mb-4 text-center">
              {this.state.feedback}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={this.handleReload}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 font-bold transition-all shadow-lg cursor-pointer"
            >
              <RefreshCcw className="w-5 h-5" />
              Recarregar Aplicativo
            </button>
            <button
              onClick={this.handleExportPdf}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold transition-all shadow-lg cursor-pointer"
            >
              <FileDown className="w-5 h-5" />
              Baixar Relatório (PDF)
            </button>
            <button
              onClick={this.handleSendEmail}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold transition-all shadow-lg cursor-pointer"
            >
              <Mail className="w-5 h-5" />
              Enviar Relatório (E-mail)
            </button>
            <button
              onClick={this.handleCopy}
              className="flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-all border border-white/15 cursor-pointer"
            >
              <Copy className="w-5 h-5" />
              Copiar Erro
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
