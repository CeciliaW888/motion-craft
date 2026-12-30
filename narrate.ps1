param([Parameter(Mandatory=$true)][string]$ProjectJson,[Parameter(Mandatory=$true)][string]$OutputDir)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
$sp=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$v=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object {$_.DisplayName -eq 'Microsoft Catherine'} | Select-Object -First 1
if($v){$sp.Voice=$v}
$method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 } | Select-Object -First 1
$project=Get-Content -LiteralPath $ProjectJson -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$lines=@(); $i=0
foreach($s in $project.scenes){
 $i++; $raw=Join-Path $OutputDir ("raw"+$i+".wav"); $clip=Join-Path $OutputDir ("scene"+$i+".wav")
 $len=([double]$s.duration).ToString([Globalization.CultureInfo]::InvariantCulture)
 if([string]::IsNullOrWhiteSpace($s.say)){
  & ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'anullsrc=r=48000:cl=mono' -t $len $clip
 }else{
  $op=$sp.SynthesizeTextToStreamAsync([string]$s.say)
  $task=$method.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null,@($op));$task.Wait();$stream=$task.Result
  $net=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream);$f=[IO.File]::Create($raw);$net.CopyTo($f);$f.Dispose();$net.Dispose()
  $actual=[double](& ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 $raw)
  $tempo=[Math]::Max(1,$actual/[Math]::Max(.3,([double]$s.duration-.25)))
  if($tempo -gt 1.5){throw "Scene $i narration is too long. Extend its duration or shorten the script."}
  $fmt=$tempo.ToString('0.0000',[Globalization.CultureInfo]::InvariantCulture)
  & ffmpeg -hide_banner -loglevel error -y -i $raw -af "atempo=$fmt,adelay=120:all=1,apad,atrim=duration=$len" -ac 1 -ar 48000 $clip
 }
 if($LASTEXITCODE -ne 0){throw "Audio failed for scene $i"}
 $lines+="file 'scene$i.wav'"
}
$list=Join-Path $OutputDir 'concat.txt';$lines | Set-Content -LiteralPath $list -Encoding ascii
& ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i $list -c copy (Join-Path $OutputDir 'voice.wav')
if($LASTEXITCODE -ne 0){throw 'Voice concatenation failed'}
Write-Output "Generated Australian English voice for $i scenes."
