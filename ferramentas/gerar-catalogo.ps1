<#
  Gera o catálogo do site a partir das pastas de fotos.

  Cada subpasta de -Origem vira uma aba do site (o nome da pasta é o nome da aba)
  e cada foto dentro dela vira um item. As fotos são redimensionadas, recebem um
  ajuste leve de níveis/cor/nitidez e são gravadas em img/catalogo/. No fim o
  arquivo catalogo.js é reescrito.

  Uso (no PowerShell, dentro da pasta roloff):
    powershell -ExecutionPolicy Bypass -File ferramentas\gerar-catalogo.ps1
    powershell -ExecutionPolicy Bypass -File ferramentas\gerar-catalogo.ps1 -Origem "D:\outra\pasta"

  Para dar nome às peças, crie dentro da pasta um arquivo nomes.txt com uma linha
  por foto, no formato:   nome-do-arquivo.jpeg = Nome da peça
  Sem nomes.txt, o nome do arquivo vira o nome da peça (ex.: "Aparador Luis XV.jpeg"), a menos que seja
  um nome automático (WhatsApp Image..., IMG_..., DSC...): aí a peça recebe "<Nome da pasta> · modelo 01"...
#>
param(
  [string]$Origem = (Join-Path $PSScriptRoot '..\..\Roloff_Imagens'),
  [int]$Grande = 1600,
  [int]$Miniatura = 800
)
$ErrorActionPreference = 'Stop'
$site = Resolve-Path (Join-Path $PSScriptRoot '..')
$Origem = Resolve-Path $Origem
$destino = Join-Path $site 'img\catalogo'

Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Runtime.InteropServices;
public static class RoloffImg {
  static ImageCodecInfo Jpg() { foreach (var c in ImageCodecInfo.GetImageEncoders()) if (c.MimeType == "image/jpeg") return c; return null; }
  // Aplica a orientação EXIF (fotos de celular) e remove a tag
  public static void Orienta(Image im) {
    foreach (var p in im.PropertyItems) {
      if (p.Id != 0x0112) continue;
      int o = BitConverter.ToUInt16(p.Value, 0);
      RotateFlipType t = RotateFlipType.RotateNoneFlipNone;
      if (o == 2) t = RotateFlipType.RotateNoneFlipX; else if (o == 3) t = RotateFlipType.Rotate180FlipNone;
      else if (o == 4) t = RotateFlipType.Rotate180FlipX; else if (o == 5) t = RotateFlipType.Rotate90FlipX;
      else if (o == 6) t = RotateFlipType.Rotate90FlipNone; else if (o == 7) t = RotateFlipType.Rotate270FlipX;
      else if (o == 8) t = RotateFlipType.Rotate270FlipNone;
      if (t != RotateFlipType.RotateNoneFlipNone) im.RotateFlip(t);
      im.RemovePropertyItem(0x0112);
    }
  }
  public static Bitmap Reduz(Image src, int lado) {
    int w = src.Width, h = src.Height; double s = Math.Min(1.0, (double)lado / Math.Max(w, h));
    w = (int)Math.Round(w * s); h = (int)Math.Round(h * s);
    var b = new Bitmap(w, h, PixelFormat.Format24bppRgb);
    using (var g = Graphics.FromImage(b)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      using (var ia = new ImageAttributes()) { ia.SetWrapMode(WrapMode.TileFlipXY); g.DrawImage(src, new Rectangle(0,0,w,h), 0,0,src.Width,src.Height, GraphicsUnit.Pixel, ia); }
    }
    return b;
  }
  // Ajuste leve: níveis pelos percentis de luminância, saturação e nitidez (unsharp 3x3)
  public static void Melhora(Bitmap b, double sat, double nit) {
    var r = new Rectangle(0,0,b.Width,b.Height);
    var d = b.LockBits(r, ImageLockMode.ReadWrite, PixelFormat.Format24bppRgb);
    int st = d.Stride, n = st * b.Height, W = b.Width, H = b.Height;
    byte[] p = new byte[n]; Marshal.Copy(d.Scan0, p, 0, n);
    int[] hist = new int[256];
    for (int y=0;y<H;y++) for (int x=0;x<W;x++){ int i=y*st+x*3; hist[(p[i]*29+p[i+1]*150+p[i+2]*77)>>8]++; }
    long tot=(long)W*H, acc=0; int lo=0, hi=255;
    for (int k=0;k<256;k++){ acc+=hist[k]; if (acc>tot*0.003){lo=k;break;} }
    acc=0; for (int k=255;k>=0;k--){ acc+=hist[k]; if (acc>tot*0.003){hi=k;break;} }
    lo=Math.Min(lo,20); hi=Math.Max(hi,235); double sc=255.0/Math.Max(1,hi-lo);
    byte[] q = new byte[n];
    for (int y=0;y<H;y++) for (int x=0;x<W;x++){
      int i=y*st+x*3; double B=(p[i]-lo)*sc, G=(p[i+1]-lo)*sc, R=(p[i+2]-lo)*sc, L=0.299*R+0.587*G+0.114*B;
      q[i]=C(L+(B-L)*sat); q[i+1]=C(L+(G-L)*sat); q[i+2]=C(L+(R-L)*sat);
    }
    Array.Copy(q, p, n);
    for (int y=1;y<H-1;y++) for (int x=1;x<W-1;x++) for (int c=0;c<3;c++){
      int i=y*st+x*3+c, s=0;
      for (int dy=-1;dy<=1;dy++) for (int dx=-1;dx<=1;dx++) s+=q[i+dy*st+dx*3];
      p[i]=C(q[i]+nit*(q[i]-s/9.0));
    }
    Marshal.Copy(p, 0, d.Scan0, n); b.UnlockBits(d);
  }
  static byte C(double v){ return (byte)(v<0?0:(v>255?255:Math.Round(v))); }
  public static void Salva(Bitmap b, string f, long qual) {
    var ep = new EncoderParameters(1); ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, qual);
    b.Save(f, Jpg(), ep);
  }
}
"@

function Get-Slug([string]$s) {
  $n = $s.Normalize([Text.NormalizationForm]::FormD); $sb = New-Object Text.StringBuilder
  foreach ($ch in $n.ToCharArray()) { if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne 'NonSpacingMark') { [void]$sb.Append($ch) } }
  ($sb.ToString().ToLower() -replace '[^a-z0-9]+','-').Trim('-')
}

if (Test-Path $destino) { Remove-Item $destino -Recurse -Force }
$cats = @()
$pastas = Get-ChildItem $Origem -Directory | Sort-Object Name
foreach ($pasta in $pastas) {
  $slug = Get-Slug $pasta.Name
  $fotos = Get-ChildItem $pasta.FullName -File | Where-Object { $_.Extension -match '^\.(jpe?g|png|webp)$' } | Sort-Object Name
  if (-not $fotos) { continue }
  $nomes = @{}
  $nomesTxt = Join-Path $pasta.FullName 'nomes.txt'
  if (Test-Path $nomesTxt) {
    Get-Content $nomesTxt -Encoding UTF8 | Where-Object { $_ -match '=' } | ForEach-Object {
      $k, $v = $_ -split '=', 2; $nomes[$k.Trim()] = $v.Trim()
    }
  }
  $dir = Join-Path $destino $slug; $dirT = Join-Path $dir 'thumb'
  New-Item -ItemType Directory -Force $dir, $dirT | Out-Null
  $itens = @(); $i = 0
  foreach ($f in $fotos) {
    $i++; $id = '{0}-{1:00}' -f $slug, $i
    $im = [System.Drawing.Image]::FromFile($f.FullName)
    try {
      [RoloffImg]::Orienta($im)
      $g = [RoloffImg]::Reduz($im, $Grande); [RoloffImg]::Melhora($g, 1.05, 0.30); [RoloffImg]::Salva($g, (Join-Path $dir "$id.jpg"), 82)
      $t = [RoloffImg]::Reduz($g, $Miniatura); [RoloffImg]::Salva($t, (Join-Path $dirT "$id.jpg"), 80)
      # nome da peça: nomes.txt > nome do arquivo (se não for nome automático de câmera/WhatsApp) > "Pasta · modelo NN"
      $base = [IO.Path]::GetFileNameWithoutExtension($f.Name).Trim()
      $automatico = $base -match '^(WhatsApp Image|IMG|DSC|PXL|DCIM|Screenshot|Captura|Foto|Image|\d)'
      $titulo = if ($nomes[$f.Name]) { $nomes[$f.Name] } elseif (-not $automatico) { $base } else { '{0} · modelo {1:00}' -f $pasta.Name, $i }
      $itens += [ordered]@{ id = $id; t = $titulo; w = $g.Width; h = $g.Height }
      $g.Dispose(); $t.Dispose()
    } finally { $im.Dispose() }
  }
  $cats += [ordered]@{ id = $slug; nome = $pasta.Name; itens = $itens }
  Write-Host ("{0,-32} {1,3} fotos" -f $pasta.Name, $itens.Count)
}

$json = ConvertTo-Json -InputObject $cats -Depth 5 -Compress
$js = "/* Gerado por ferramentas/gerar-catalogo.ps1 em $(Get-Date -Format 'yyyy-MM-dd HH:mm') - não edite à mão, rode o script de novo. */`nwindow.CATALOGO = $json;`n"
[IO.File]::WriteAllText((Join-Path $site 'catalogo.js'), $js, (New-Object Text.UTF8Encoding $false))
$mb = (Get-ChildItem $destino -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("catalogo.js gravado · {0} abas · {1:N1} MB de imagens" -f $cats.Count, $mb)
