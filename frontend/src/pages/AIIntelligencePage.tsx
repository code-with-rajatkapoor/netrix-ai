import { useState, useEffect, useRef } from 'react';
import { 
  Send, 
  Loader2, 
  Bot, 
  Sparkles, 
  Copy, 
  MessageSquare,
  Brain,
  Zap,
} from 'lucide-react';
import { networkApi } from '../api/client';
import { cn } from '../utils/helpers';

interface AIIntelligenceProps {
  networkId: string;
  network: any;
}

const SUGGESTED_QUESTIONS = [
  "Why is the Admin-Root account considered high risk?",
  "What are the most critical attack paths in this network?",
  "Explain the risk factors for the database server DB-Prod-01",
  "What defensive controls would most reduce network risk?",
  "Which nodes have the highest betweenness centrality and why does it matter?",
  "Summarize the overall network security posture",
];

export default function AIIntelligencePage({ networkId, network }: AIIntelligenceProps) {
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; content: string; sources?: string[]; timestamp: Date }>>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Handle URL query params for node context (e.g., from Network Explorer)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const nodeId = params.get('node_id');
    const nodeName = params.get('node_name');
    if (nodeId && nodeName) {
      const question = `Why is ${nodeName} considered a risky node?`;
      setInput(question);
      handleSend(question);
      // Clear URL params
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (question?: string) => {
    const query = question || input.trim();
    if (!query || isLoading) return;

    setInput('');
    setError(null);
    
    const userMessage = { role: 'user' as const, content: query, timestamp: new Date() };
    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const response = await networkApi.aiExplain({
        query,
        context: {
          networkId,
          nodeCount: network?.nodes?.length ?? 0,
          edgeCount: network?.edges?.length ?? 0,
        },
        network_id: networkId,
      });

      const assistantMessage = {
        role: 'assistant' as const,
        content: response.data.explanation,
        sources: response.data.sources,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMessage]);
    } catch (err) {
      console.error('AI explain failed:', err);
      setError('Failed to get AI explanation. Please try again.');
      setMessages(prev => [...prev, {
        role: 'assistant' as const,
        content: 'Sorry, I encountered an error. Please try again or check your connection.',
        timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] bg-card border border-border rounded-xl overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-border bg-muted/30">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Bot className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold">AI Intelligence</h2>
              <p className="text-sm text-muted-foreground">Ask questions about network analysis results</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Powered by Netrix AI</span>
            <Sparkles className="w-4 h-4 text-primary" />
          </div>
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
            <Bot className="w-16 h-16 mb-4 opacity-30" />
            <p className="text-lg font-medium mb-2">Start a conversation</p>
            <p className="text-sm mb-6">Ask me about attack paths, node risks, or defensive strategies</p>
            <div className="flex flex-wrap gap-2 justify-center max-w-md">
              {SUGGESTED_QUESTIONS.slice(0, 4).map((q, i) => (
                <button
                  key={i}
                  onClick={() => handleSend(q)}
                  className="text-left px-3 py-2 bg-background border border-border rounded-lg text-sm hover:bg-accent transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((msg, index) => (
              <div key={index} className={cn('flex gap-3', msg.role === 'user' && 'flex-row-reverse')}>
                <div className={cn(
                  'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                  msg.role === 'user' ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary'
                )}>
                  {msg.role === 'user' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : (
                    <Brain className="w-4 h-4" />
                  )}
                </div>
                <div className={cn(
                  'max-w-[80%] rounded-2xl px-4 py-3',
                  msg.role === 'user' 
                    ? 'bg-primary text-primary-foreground rounded-br-none' 
                    : 'bg-muted/50 border border-border rounded-bl-none'
                )}>
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    {msg.content.split('\n').map((line, i) => (
                      <p key={i} className="whitespace-pre-wrap">{line}</p>
                    ))}
                  </div>
                  
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 pt-3 border-t border-border/50">
                      <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                        <Zap className="w-3 h-3" />
                        Sources:
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {msg.sources.map((source, i) => (
                          <span key={i} className="px-2 py-0.5 bg-muted rounded text-xs text-muted-foreground">
                            {source}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-2 flex items-center gap-2">
                    <button
                      onClick={() => copyToClipboard(msg.content)}
                      className="p-1 hover:bg-accent rounded text-xs text-muted-foreground hover:text-foreground transition-colors"
                      title="Copy"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <span className="text-xs text-muted-foreground">
                      {msg.timestamp.toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </>
        )}

        {isLoading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
            </div>
            <div className="bg-muted/50 border border-border rounded-2xl rounded-bl-none px-4 py-3 animate-pulse">
              <div className="h-4 bg-muted rounded w-3/4 mb-2" />
              <div className="h-4 bg-muted rounded w-1/2" />
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-4 border-t border-border bg-muted/30">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), handleSend())}
            placeholder="Ask about attack paths, node risks, defenses..."
            className="flex-1 px-4 py-2.5 bg-background border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary focus:border-transparent"
            disabled={isLoading}
          />
          <button
            onClick={() => handleSend()}
            disabled={isLoading || !input.trim()}
            className="px-6 py-2.5 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            {isLoading ? 'Thinking...' : 'Send'}
          </button>
        </div>
        
        {messages.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="text-xs text-muted-foreground">Suggested:</span>
            {SUGGESTED_QUESTIONS.slice(4).map((q, i) => (
              <button
                key={i}
                onClick={() => handleSend(q)}
                className="px-3 py-1 bg-background border border-border rounded text-xs hover:bg-accent transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}