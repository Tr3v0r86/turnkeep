# Build Bambu Studio project plates for a Bambu Lab A1 mini, 0.4 nozzle, Bambu PLA Matte, 0.20 mm.
# Run build.py first. Output: out\print\*.3mf (arranged, presets set, NOT sliced).
# Command-line slicing crashes in Bambu Studio 02.05.00.66 on this PC (access violation),
# so each plate is opened in Bambu Studio and sliced there with one click.
$bs  = if ($env:BAMBU_STUDIO) { $env:BAMBU_STUDIO } else { "C:\Program Files\Bambu Studio\bambu-studio.exe" }
$sys = if ($env:BAMBU_PROFILES) { $env:BAMBU_PROFILES } else { "$env:APPDATA\BambuStudio\system\BBL" }
$out = Join-Path $PSScriptRoot "out"
$print = Join-Path $out "print"
New-Item -ItemType Directory -Force $print | Out-Null
$set = "`"$sys\machine\Bambu Lab A1 mini 0.4 nozzle.json;$sys\process\0.20mm Standard @BBL A1M.json`""
$fil = "`"$sys\filament\Bambu PLA Matte @BBL A1M.json`""

function New-Plate($name, $stls) {
  $files = $stls | ForEach-Object { "`"$out\$_`"" }
  $a = @('--orient','0','--arrange','1','--load-settings',$set,'--load-filaments',$fil,
         '--outputdir',"`"$print`"",'--export-3mf',"$name.3mf") + $files
  $p = Start-Process -FilePath $bs -ArgumentList $a -Wait -PassThru -NoNewWindow `
       -RedirectStandardOutput "$env:TEMP\plate_$name.log" -RedirectStandardError "$env:TEMP\plate_$name.err"
  $f = Get-Item (Join-Path $print "$name.3mf") -ErrorAction SilentlyContinue
  "{0}: exit {1}, {2} bytes" -f $name, $p.ExitCode, $(if ($f) { $f.Length } else { 0 })
}

New-Plate '1_coupon_a_magnet_station' @('coupon_a.stl')
New-Plate '2_coupon_b_electronics'    @('coupon_b.stl','coupon_b2.stl')
New-Plate '3_coupon_c_fit_tray'       @('coupon_c.stl')
New-Plate '4_case_base_lid_bezel'     @('base.stl','lid.stl','bezel.stl')
