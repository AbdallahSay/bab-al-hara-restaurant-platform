using System.Security.Claims;
using BabAlHara.Api.Platform.Security;
using BabAlHara.Application.RestaurantProfile;
using BabAlHara.Infrastructure.Identity;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;

namespace BabAlHara.Api.Features.RestaurantProfile;

public static class RestaurantProfileEndpoints
{
    public static IEndpointRouteBuilder MapRestaurantProfileEndpoints(this IEndpointRouteBuilder endpoints)
    {
        ArgumentNullException.ThrowIfNull(endpoints);

        endpoints
            .MapGet(
                "/api/restaurant/profile",
                async (
                    [FromServices] IRestaurantProfileService service,
                    CancellationToken cancellationToken) =>
                {
                    var response = await service.GetPublicProfileAsync(cancellationToken);
                    return Results.Ok(response);
                })
            .AllowAnonymous()
            .WithName("GetRestaurantPublicProfile")
            .WithTags("Restaurant profile")
            .Produces<PublicRestaurantProfileResponse>();

        var management = endpoints
            .MapGroup("/api/management/restaurant/profile")
            .RequireAuthorization(AuthorizationPolicies.Management)
            .WithTags("Restaurant profile management");

        management
            .MapGet(
                "",
                async (
                    [FromServices] IRestaurantProfileService service,
                    CancellationToken cancellationToken) =>
                {
                    var dto = await service.GetProfileAsync(cancellationToken);
                    return Results.Ok(dto);
                })
            .WithName("GetRestaurantProfile")
            .Produces<RestaurantProfileDto>();

        management
            .MapPut(
                "",
                async (
                    [FromBody] UpdateRestaurantProfileRequest request,
                    [FromServices] IRestaurantProfileService service,
                    [FromServices] UserManager<StaffUser> userManager,
                    ClaimsPrincipal user,
                    CancellationToken cancellationToken) =>
                {
                    var updatedBy = await ResolveDisplayNameAsync(userManager, user);

                    var command = new UpdateRestaurantProfileCommand(
                        request.NameAr,
                        request.NameEn,
                        request.TaglineAr,
                        request.TaglineEn,
                        request.PrimaryColor,
                        request.Phone,
                        request.WhatsApp,
                        request.AddressAr,
                        request.AddressEn,
                        request.WorkingHoursAr,
                        request.WorkingHoursEn,
                        request.AboutAr,
                        request.AboutEn,
                        request.ReceiptFooterAr,
                        request.ReceiptFooterEn,
                        request.TaxPercent,
                        request.ServiceChargePercent,
                        request.RowVersion,
                        updatedBy);

                    var outcome = await service.UpdateProfileAsync(command, cancellationToken);
                    return FormatOutcome(outcome);
                })
            .WithMetadata(new RequireAntiforgeryTokenAttribute(true))
            .WithName("UpdateRestaurantProfile")
            .Produces<RestaurantProfileDto>()
            .ProducesProblem(StatusCodes.Status400BadRequest)
            .ProducesProblem(StatusCodes.Status409Conflict);

        management
            .MapPost(
                "/logo",
                async (
                    IFormFile file,
                    [FromServices] IRestaurantProfileService service,
                    [FromServices] UserManager<StaffUser> userManager,
                    ClaimsPrincipal user,
                    CancellationToken cancellationToken) =>
                {
                    if (file is null || file.Length == 0)
                    {
                        return Results.Problem(
                            title: "Validation Error",
                            detail: "No logo file was provided.",
                            statusCode: StatusCodes.Status400BadRequest,
                            extensions: new Dictionary<string, object?> { ["code"] = "missing_file" });
                    }

                    var updatedBy = await ResolveDisplayNameAsync(userManager, user);

                    await using var stream = file.OpenReadStream();
                    var outcome = await service.UploadLogoAsync(
                        stream,
                        file.ContentType,
                        file.FileName,
                        file.Length,
                        updatedBy,
                        cancellationToken);

                    return FormatOutcome(outcome);
                })
            .WithMetadata(new RequireAntiforgeryTokenAttribute(true))
            .DisableAntiforgery()
            .WithName("UploadRestaurantLogo")
            .Produces<RestaurantProfileDto>()
            .ProducesProblem(StatusCodes.Status400BadRequest);

        management
            .MapDelete(
                "/logo",
                async (
                    [FromServices] IRestaurantProfileService service,
                    [FromServices] UserManager<StaffUser> userManager,
                    ClaimsPrincipal user,
                    CancellationToken cancellationToken) =>
                {
                    var updatedBy = await ResolveDisplayNameAsync(userManager, user);
                    var outcome = await service.RemoveLogoAsync(null, updatedBy, cancellationToken);
                    return FormatOutcome(outcome);
                })
            .WithMetadata(new RequireAntiforgeryTokenAttribute(true))
            .WithName("RemoveRestaurantLogo")
            .Produces<RestaurantProfileDto>()
            .ProducesProblem(StatusCodes.Status409Conflict);

        return endpoints;
    }

    private static async Task<string> ResolveDisplayNameAsync(
        UserManager<StaffUser> userManager,
        ClaimsPrincipal user)
    {
        var staffUser = await userManager.GetUserAsync(user);
        return staffUser?.DisplayName ?? user.Identity?.Name ?? "Staff";
    }

    private static IResult FormatOutcome(RestaurantProfileOutcome outcome) =>
        outcome.Status switch
        {
            RestaurantProfileResultStatus.Success => Results.Ok(outcome.Profile),
            RestaurantProfileResultStatus.Conflict => Results.Conflict(new ProblemDetails
            {
                Title = "Concurrency Conflict",
                Detail = "The restaurant profile has been modified by another staff member. Please refresh and try again."
            }),
            _ => Results.Problem(
                title: "Validation Error",
                detail: outcome.ErrorMessage ?? "The restaurant profile values are invalid.",
                statusCode: StatusCodes.Status400BadRequest,
                extensions: new Dictionary<string, object?> { ["code"] = "validation_error" }),
        };
}
