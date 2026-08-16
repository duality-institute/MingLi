import AppKit
import Foundation
import PDFKit
import Vision

guard CommandLine.arguments.count >= 3 else {
    fputs("usage: swift ocr.swift <pdf> <page> [scale]\n", stderr)
    exit(2)
}

let pdfPath = CommandLine.arguments[1]
let pageNumber = Int(CommandLine.arguments[2]) ?? 1
let scale = CommandLine.arguments.count >= 4 ? (Double(CommandLine.arguments[3]) ?? 2.5) : 2.5

guard let document = PDFDocument(url: URL(fileURLWithPath: pdfPath)),
      let page = document.page(at: pageNumber - 1) else {
    fputs("cannot open page \(pageNumber) of \(pdfPath)\n", stderr)
    exit(1)
}

let bounds = page.bounds(for: .mediaBox)
let width = max(1, Int(ceil(bounds.width * scale)))
let height = max(1, Int(ceil(bounds.height * scale)))
let colorSpace = CGColorSpaceCreateDeviceRGB()

guard let context = CGContext(
    data: nil,
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fputs("cannot create image context\n", stderr)
    exit(1)
}

context.setFillColor(NSColor.white.cgColor)
context.fill(CGRect(x: 0, y: 0, width: width, height: height))
context.saveGState()
context.scaleBy(x: scale, y: scale)
page.draw(with: .mediaBox, to: context)
context.restoreGState()

guard let image = context.makeImage() else {
    fputs("cannot render PDF page\n", stderr)
    exit(1)
}

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
request.usesLanguageCorrection = true
request.minimumTextHeight = 0.006

let handler = VNImageRequestHandler(cgImage: image)
try handler.perform([request])

let observations = (request.results ?? []).sorted { left, right in
    let rowDelta = left.boundingBox.midY - right.boundingBox.midY
    if abs(rowDelta) > 0.012 { return rowDelta > 0 }
    return left.boundingBox.minX < right.boundingBox.minX
}

for observation in observations {
    guard let candidate = observation.topCandidates(1).first else { continue }
    print(candidate.string)
}
