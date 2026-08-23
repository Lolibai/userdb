namespace UserDb.Domain.Exceptions;

/// <summary>Base for failures the API translates into HTTP status codes.</summary>
public abstract class DomainException(string message) : Exception(message);

public sealed class UserNotFoundException(string id)
    : DomainException($"User {id} does not exist");

public sealed class DuplicateUserNameException(string name)
    : DomainException($"User \"{name}\" already exists");

public sealed class InvalidCredentialsException()
    : DomainException("Invalid name or password");
