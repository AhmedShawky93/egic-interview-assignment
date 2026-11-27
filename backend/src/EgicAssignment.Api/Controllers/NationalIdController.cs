using EgicAssignment.Core.NationalId;
using Microsoft.AspNetCore.Mvc;

namespace EgicAssignment.Api.Controllers;

[ApiController]
[Route("api/national-id")]
public class NationalIdController : ControllerBase
{
    [HttpPost("parse")]
    public ActionResult<NationalIdResultDto> Parse([FromBody] ParseNationalIdRequestDto request)
    {
        if (!string.IsNullOrWhiteSpace(request.NationalId))
        {
            var result = EgyptianNationalIdParser.Parse(
                request.NationalId,
                request.FullName,
                extractionSource: "parsed-id");
            return Ok(result);
        }

        if (!string.IsNullOrWhiteSpace(request.RawOcrText))
        {
            var result = EgyptianNationalIdParser.ExtractFromOcrText(
                request.RawOcrText,
                request.FullName,
                extractionSource: "ocr");
            return Ok(result);
        }

        return Ok(EgyptianNationalIdParser.Parse(string.Empty, request.FullName));
    }
}
