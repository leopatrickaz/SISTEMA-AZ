// ============================================================
//  AZ Remanufaturados — Banco de Dados (Supabase)
//  Funções de acesso reutilizáveis por todos os módulos
// ============================================================

const AZ_DB = {

  // Retorna o nome da tabela prefixado conforme a empresa ativa na sessão.
  // Ex: AZ_DB.tbl('vendas') -> 'az_vendas' (AZ Remanufaturados) ou 'azp_vendas' (AZ Pesados)
  tbl(base) {
    const empresa = (typeof AZ_EMPRESA !== 'undefined') ? AZ_EMPRESA.atual() : null;
    const prefix = empresa ? empresa.tablePrefix : 'az_';
    return prefix + base;
  },

  // Requisição genérica ao Supabase REST API
  async query(table, queryString = '', method = 'GET', body = null) {
    const { url, key } = AZ_CONFIG.supabase;
    const endpoint = `${url}/rest/v1/${table}${queryString}`;

    const opts = {
      method,
      headers: {
        'apikey': key,
        'Authorization': `Bearer ${key}`,
        'Content-Type': 'application/json',
        'Prefer': method === 'POST' ? 'return=representation'
                : method === 'PATCH' ? 'return=representation'
                : ''
      }
    };

    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(endpoint, opts);

    if (!res.ok) {
      const err = await res.text();
      throw new Error(err);
    }

    if (res.status === 204) return null;
    return res.json();
  },

  // Atalhos semânticos
  async get(table, queryString = '')            { return this.query(table, queryString, 'GET'); },
  async insert(table, body)                     { return this.query(table, '', 'POST', body); },
  async update(table, id, body)                 { return this.query(table, `?id=eq.${id}`, 'PATCH', body); },
  async remove(table, id)                       { return this.query(table, `?id=eq.${id}`, 'DELETE'); },

  // Arquivos no Supabase Storage (fotos, PDFs gerados etc.)
  storage: {
    _base() { return `${AZ_CONFIG.supabase.url}/storage/v1`; },

    _headers(extra) {
      const { key } = AZ_CONFIG.supabase;
      return Object.assign({ apikey: key, Authorization: `Bearer ${key}` }, extra || {});
    },

    // Monta o caminho do arquivo no bucket. O Storage recusa acento na chave
    // (erro InvalidKey), então aqui eles são removidos — o nome bonito, com
    // acento, continua valendo no download (vai salvo no banco).
    caminho(...partes) {
      return partes.filter(Boolean).map(parte => {
        const limpo = String(parte)
          .normalize('NFD').replace(/[̀-ͯ]/g, '')   // tira acentos
          .replace(/[^A-Za-z0-9 ._()-]/g, '-')                // só o que o Storage aceita
          .trim();
        return encodeURIComponent(limpo);
      }).join('/');
    },

    publicUrl(bucket, caminho) { return `${this._base()}/object/public/${bucket}/${caminho}`; },

    // Envia um Blob/File e devolve a URL pública do arquivo
    async upload(bucket, caminho, blob, contentType) {
      const res = await fetch(`${this._base()}/object/${bucket}/${caminho}`, {
        method: 'POST',
        headers: this._headers({
          'Content-Type': contentType || blob.type || 'application/octet-stream',
          'x-upsert': 'true'
        }),
        body: blob
      });
      if (!res.ok) throw new Error(await res.text());
      return this.publicUrl(bucket, caminho);
    },

    async remove(bucket, caminho) {
      const res = await fetch(`${this._base()}/object/${bucket}/${caminho}`, {
        method: 'DELETE',
        headers: this._headers()
      });
      if (!res.ok && res.status !== 404) throw new Error(await res.text());
    }
  }

};
