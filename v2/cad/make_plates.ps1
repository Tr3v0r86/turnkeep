# Build Bambu Studio project plates for a Bambu Lab A1 mini, 0.4 nozzle, Bambu PLA Matte, 0.20 mm.
# Run build.py first. Output: out\print\*.3mf (arranged, presets set, NOT sliced).
# Command-line slicing crashes in Bambu Studio 02.05.00.66 on this PC (access violation),
# so each plate is opened in Bambu Studio and sliced there with one click.
# The system profiles only name their parents, and the command line does not follow them,
# so each profile is merged with its whole chain first.
$bs  = if ($env:BAMBU_STUDIO) { $env:BAMBU_STUDIO } else { "C:\Program Files\Bambu Studio\bambu-studio.exe" }
$sys = if ($env:BAMBU_PROFILES) { $env:BAMBU_PROFILES } else { "$env:APPDATA\BambuStudio\system\BBL" }
$out = Join-Path $PSScriptRoot "out"
$print = Join-Path $out "print"
$flat = Join-Path $env:TEMP "turnkeep_profiles"
New-Item -ItemType Directory -Force $print, $flat | Out-Null

function Get-Flat($folder, $name) {
  $j = Get-Content (Join-Path $sys "$folder\$name.json") -Raw -Encoding UTF8 | ConvertFrom-Json
  $h = [ordered]@{}
  if ($j.inherits) { $h = Get-Flat $folder $j.inherits }
  foreach ($inc in $j.include) {
    $t = Get-Flat $folder $inc
    foreach ($k in @($t.Keys)) { if ($k -notin 'type','name','from','instantiation') { $h[$k] = $t[$k] } }
  }
  foreach ($p in $j.PSObject.Properties) { if ($p.Name -notin 'inherits','include') { $h[$p.Name] = $p.Value } }
  return $h
}

function Save-Flat($file, $h) {
  $path = Join-Path $flat $file
  [IO.File]::WriteAllText($path, ($h | ConvertTo-Json -Depth 8))
  return $path
}

$machine = Save-Flat 'machine.json' (Get-Flat 'machine' 'Bambu Lab A1 mini 0.4 nozzle')
$h = Get-Flat 'process' '0.20mm Standard @BBL A1M'
$h['wall_generator'] = 'arachne'        # thin snap leg, rails, tongues and post rings
$process = Save-Flat 'process.json' $h
$h['wall_loops'] = '4'
$process4 = Save-Flat 'process_4walls.json' $h
$filament = Save-Flat 'filament.json' (Get-Flat 'filament' 'Bambu PLA Matte @BBL A1M')

function New-Plate($name, $stls, $proc = $process) {
  $files = $stls | ForEach-Object { "`"$out\$_`"" }
  $a = @('--orient','0','--arrange','1','--load-settings',"`"$machine;$proc`"",
         '--load-filaments',"`"$filament`"",
         '--outputdir',"`"$print`"",'--export-3mf',"$name.3mf") + $files
  $p = Start-Process -FilePath $bs -ArgumentList $a -Wait -PassThru -NoNewWindow `
       -RedirectStandardOutput "$env:TEMP\plate_$name.log" -RedirectStandardError "$env:TEMP\plate_$name.err"
  $f = Get-Item (Join-Path $print "$name.3mf") -ErrorAction SilentlyContinue
  "{0}: exit {1}, {2} bytes" -f $name, $p.ExitCode, $(if ($f) { $f.Length } else { 0 })
}

New-Plate '1_coupon_a_magnet_station' @('coupon_a.stl')
New-Plate '2_coupon_b_electronics'    @('coupon_b.stl','coupon_b2.stl','guard.stl')
New-Plate '3_coupon_c_fit_tray'       @('coupon_c.stl')
New-Plate '4_coupon_dock'             @('coupon_dock.stl')
New-Plate '5_case_base_lid'           @('base.stl','lid.stl')
New-Plate '6_case_bezel_x2_guard'     @('bezel.stl','bezel.stl','guard.stl') $process4
